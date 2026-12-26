from datetime import datetime, date
from sqlalchemy import (String, Integer, Float, Date, DateTime, ForeignKey, Index, UniqueConstraint, Text, Boolean)
from sqlalchemy.orm import Mapped, mapped_column
from .db import Base


class Commodity(Base):
    __tablename__ = "commodities"
    commodity_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    commodity_name: Mapped[str] = mapped_column(String(100), unique=True)
    category: Mapped[str] = mapped_column(String(100))
    grp: Mapped[str] = mapped_column(String(50))
    std_unit: Mapped[str] = mapped_column(String(20))
    basket_weight: Mapped[float] = mapped_column(Float, default=0)


class Market(Base):
    __tablename__ = "markets"
    market_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    market_name: Mapped[str] = mapped_column(String(150), unique=True)
    district: Mapped[str | None] = mapped_column(String(100))
    state: Mapped[str] = mapped_column(String(100), default="Tamil Nadu")
    latitude: Mapped[float | None] = mapped_column(Float)
    longitude: Mapped[float | None] = mapped_column(Float)


class PriceRecord(Base):
    __tablename__ = "price_records"
    record_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    commodity_id: Mapped[int] = mapped_column(ForeignKey("commodities.commodity_id"))
    market_id: Mapped[int] = mapped_column(ForeignKey("markets.market_id"))
    observation_date: Mapped[date] = mapped_column(Date)
    price_type: Mapped[str] = mapped_column(String(20))          # wholesale | retail (never mixed)
    variety: Mapped[str] = mapped_column(String(100), default="")
    min_price: Mapped[float | None] = mapped_column(Float)       # original value / unit
    max_price: Mapped[float | None] = mapped_column(Float)
    modal_price: Mapped[float | None] = mapped_column(Float)
    unit: Mapped[str] = mapped_column(String(30))                # original unit e.g. INR/quintal
    std_min: Mapped[float | None] = mapped_column(Float)         # converted to INR per std unit
    std_max: Mapped[float | None] = mapped_column(Float)
    std_modal: Mapped[float | None] = mapped_column(Float)
    std_unit: Mapped[str] = mapped_column(String(20))
    arrival_quantity: Mapped[float | None] = mapped_column(Float)  # tonnes (wholesale only)
    source_name: Mapped[str] = mapped_column(String(100))
    source_record_id: Mapped[str | None] = mapped_column(String(120))
    quality_flag: Mapped[str] = mapped_column(String(30), default="ok")
    collected_at: Mapped[datetime] = mapped_column(DateTime)
    __table_args__ = (
        UniqueConstraint("source_name", "market_id", "commodity_id", "variety", "observation_date", "price_type", name="uq_price_key"),
        Index("ix_price_main", "commodity_id", "price_type", "observation_date"),
        Index("ix_price_market", "market_id", "commodity_id", "price_type", "observation_date"),
    )


class WeatherRecord(Base):
    __tablename__ = "weather_records"
    weather_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    location: Mapped[str] = mapped_column(String(100))
    observation_date: Mapped[date] = mapped_column(Date)
    rainfall_mm: Mapped[float | None] = mapped_column(Float)
    temperature_c: Mapped[float | None] = mapped_column(Float)
    source_name: Mapped[str] = mapped_column(String(100))
    __table_args__ = (Index("ix_weather", "location", "observation_date"),)


class Alert(Base):
    __tablename__ = "alerts"
    alert_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    commodity_id: Mapped[int] = mapped_column(ForeignKey("commodities.commodity_id"))
    market_id: Mapped[int] = mapped_column(ForeignKey("markets.market_id"))
    price_type: Mapped[str] = mapped_column(String(20))
    observation_date: Mapped[date] = mapped_column(Date)
    alert_type: Mapped[str] = mapped_column(String(80))          # methods that fired
    direction: Mapped[str] = mapped_column(String(10))
    observed_value: Mapped[float] = mapped_column(Float)
    baseline: Mapped[float] = mapped_column(Float)
    pct_change: Mapped[float | None] = mapped_column(Float)
    zscore: Mapped[float | None] = mapped_column(Float)
    severity: Mapped[str] = mapped_column(String(10))
    status: Mapped[str] = mapped_column(String(20), default="new")  # new | reviewed | dismissed
    source_name: Mapped[str] = mapped_column(String(100))
    source_record_id: Mapped[str | None] = mapped_column(String(120))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    __table_args__ = (Index("ix_alert_date", "observation_date"),)


class Forecast(Base):
    __tablename__ = "forecasts"
    forecast_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    run_id: Mapped[int] = mapped_column(Integer, index=True)
    commodity_id: Mapped[int] = mapped_column(ForeignKey("commodities.commodity_id"))
    market_id: Mapped[int | None] = mapped_column(ForeignKey("markets.market_id"), nullable=True)  # null = national average
    price_type: Mapped[str] = mapped_column(String(20))
    forecast_date: Mapped[date] = mapped_column(Date)
    predicted_price: Mapped[float] = mapped_column(Float)
    lower_bound: Mapped[float] = mapped_column(Float)
    upper_bound: Mapped[float] = mapped_column(Float)
    model_name: Mapped[str] = mapped_column(String(100))
    model_version: Mapped[str] = mapped_column(String(50))


class ModelRun(Base):
    __tablename__ = "model_runs"
    run_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    commodity_id: Mapped[int] = mapped_column(ForeignKey("commodities.commodity_id"))
    market_id: Mapped[int | None] = mapped_column(ForeignKey("markets.market_id"), nullable=True)
    price_type: Mapped[str] = mapped_column(String(20))
    horizon: Mapped[int] = mapped_column(Integer)
    best_model: Mapped[str] = mapped_column(String(100))
    model_version: Mapped[str] = mapped_column(String(50))
    train_start: Mapped[date] = mapped_column(Date)
    train_end: Mapped[date] = mapped_column(Date)
    metrics_json: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class PipelineRun(Base):
    __tablename__ = "pipeline_runs"
    run_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    source_name: Mapped[str] = mapped_column(String(100))
    file_name: Mapped[str] = mapped_column(String(200))
    engine: Mapped[str] = mapped_column(String(30))
    records_ingested: Mapped[int] = mapped_column(Integer)
    records_valid: Mapped[int] = mapped_column(Integer)
    records_quarantined: Mapped[int] = mapped_column(Integer)
    duplicates_removed: Mapped[int] = mapped_column(Integer)
    records_loaded: Mapped[int] = mapped_column(Integer)
    duration_s: Mapped[float] = mapped_column(Float)
    throughput_rps: Mapped[float] = mapped_column(Float)
    stage_json: Mapped[str] = mapped_column(Text)
    quarantine_json: Mapped[str] = mapped_column(Text)
    started_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
