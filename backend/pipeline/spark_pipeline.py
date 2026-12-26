"""Optional PySpark implementation of the cleaning stage (same rules as app.services.pipeline.clean_prices).

Run standalone:  python -m pipeline.spark_pipeline data/raw/agmarknet_wholesale_SIMULATED.csv wholesale
Needs:           pip install pyspark   and Java 11+ on PATH.
Writes cleaned data as partitioned Parquet to data/processed_spark/ and returns pandas frames for the DB-load stage.
"""
import sys, time
from pathlib import Path
import pandas as pd

_SPARK = None


def get_spark():
    global _SPARK
    if _SPARK is None:
        from pyspark.sql import SparkSession
        _SPARK = (SparkSession.builder.master("local[*]").appName("foodpulse-clean").config("spark.ui.enabled", "false").config("spark.sql.ansi.enabled", "false")
                  .config("spark.sql.shuffle.partitions", "8").config("spark.driver.memory", "2g").getOrCreate())
        _SPARK.sparkContext.setLogLevel("ERROR")
    return _SPARK


def spark_clean(path, kind: str, source_name: str):
    from pyspark.sql import functions as F, types as T
    from app.config import DATA
    from app.services.pipeline import CANON_C, CANON_M, UNIT_FACTOR, CAT
    spark = get_spark(); t0 = time.time()
    df = spark.read.option("header", True).csv(str(path))
    for c in df.columns: df = df.withColumnRenamed(c, c.strip().lower().replace(" ", "_").replace("-", "_"))
    ren = {"arrival_date": "date", "centre": "market", "modal_price": "modal", "min_price": "min", "max_price": "max", "retail_price": "modal", "arrivals_tonnes": "arrivals"}
    for a, b in ren.items():
        if a in df.columns: df = df.withColumnRenamed(a, b)
    for c, dflt in (("variety", ""), ("grade", ""), ("unit", "Rs/quintal" if kind == "wholesale" else "Rs/kg"), ("min", None), ("max", None), ("arrivals", None), ("record_id", None)):
        if c not in df.columns: df = df.withColumn(c, F.lit(dflt))
    n0 = df.count()
    cm = F.create_map([F.lit(x) for kv in CANON_C.items() for x in kv]); mm = F.create_map([F.lit(x) for kv in CANON_M.items() for x in kv])
    um = F.create_map([F.lit(x) for k, v in UNIT_FACTOR.items() for x in (k, F.lit(v[1]).cast("double"))])
    ul = F.create_map([F.lit(x) for k, v in UNIT_FACTOR.items() for x in (k, v[0])]); us = F.create_map([F.lit(x) for k, v in UNIT_FACTOR.items() for x in (k, v[2])])
    cu = F.create_map([F.lit(x) for k, v in CAT.items() for x in (k, v[3])])
    norm = lambda col: F.lower(F.regexp_replace(F.trim(col.cast("string")), r"\s+", " "))
    df = (df.withColumn("commodity_src", F.col("commodity")).withColumn("market_src", F.col("market"))
            .withColumn("observation_date", F.coalesce(F.to_date("date", "yyyy-MM-dd"), F.to_date("date", "dd/MM/yyyy")))
            .withColumn("commodity", cm[norm(F.col("commodity"))])
            .withColumn("market", F.coalesce(mm[norm(F.col("market"))], F.initcap(F.trim(F.col("market")))))
            .withColumn("unit_key", F.regexp_replace(norm(F.col("unit")), " ", ""))
            .withColumn("modal", F.col("modal").cast("double")).withColumn("min", F.col("min").cast("double")).withColumn("max", F.col("max").cast("double"))
            .withColumn("arrivals", F.col("arrivals").cast("double")))
    df = (df.withColumn("factor", um[F.col("unit_key")]).withColumn("unit_std_label", ul[F.col("unit_key")]).withColumn("std_unit", us[F.col("unit_key")])
            .withColumn("std_modal", F.col("modal") * F.col("factor")).withColumn("std_min", F.col("min") * F.col("factor")).withColumn("std_max", F.col("max") * F.col("factor")))
    reason = (F.when(F.col("observation_date").isNull(), "invalid_date").when(F.col("commodity").isNull(), "unmapped_commodity").when(F.col("market").isNull(), "unmapped_market")
               .when(F.col("modal").isNull(), "missing_price").when(F.col("modal") <= 0, "non_positive_price")
               .when(F.col("min").isNotNull() & F.col("max").isNotNull() & (F.col("min") > F.col("max")), "min_gt_max").when(F.col("factor").isNull(), "unknown_unit")
               .when(F.col("std_modal") > 5000, "implausible_price").when(cu[F.col("commodity")] != F.col("std_unit"), "unit_mismatch_for_commodity"))
    df = df.withColumn("reason", reason).cache()
    bad = df.filter(F.col("reason").isNotNull()); ok = df.filter(F.col("reason").isNull())
    before = ok.count(); ok = ok.dropDuplicates(["market", "commodity", "variety", "observation_date"]); valid = ok.count()
    ok = ok.withColumn("price_type", F.lit(kind)).withColumn("source_name", F.lit(source_name)).withColumn("quality_flag", F.lit("ok"))
    out = DATA / "processed_spark" / f"price_type={kind}"; ok.write.mode("overwrite").parquet(str(out))
    reasons = {r["reason"]: r["count"] for r in bad.groupBy("reason").count().collect()}
    ok_pd, bad_pd = ok.toPandas(), bad.toPandas()
    for c in ("observation_date",):
        ok_pd[c] = pd.to_datetime(ok_pd[c]); bad_pd[c] = pd.to_datetime(bad_pd[c])
    ok_pd = ok_pd.rename(columns={"record_id": "record_id"})
    stats = {"ingested": n0, "valid": valid, "quarantined": int(bad_pd.shape[0]), "duplicates": before - valid, "reasons": reasons,
             "stages": {"spark_total_s": round(time.time() - t0, 2)}}
    df.unpersist()
    return ok_pd, bad_pd, stats


if __name__ == "__main__":
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
    f, kind = sys.argv[1], (sys.argv[2] if len(sys.argv) > 2 else "wholesale")
    t = time.time(); ok, bad, st = spark_clean(f, kind, "SPARK_CLI")
    print(f"{st['ingested']} rows -> {st['valid']} valid, {st['quarantined']} quarantined, {st['duplicates']} duplicates in {time.time()-t:.1f}s")
