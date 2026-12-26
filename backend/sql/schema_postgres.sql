-- PostgreSQL schema for FoodPulse (generated from app/models.py). The app can also create it automatically:
--   set DATABASE_URL=postgresql+psycopg2://user:pass@localhost:5432/foodpulse and start the API.

CREATE TABLE commodities (
	commodity_id SERIAL NOT NULL, 
	commodity_name VARCHAR(100) NOT NULL, 
	category VARCHAR(100) NOT NULL, 
	grp VARCHAR(50) NOT NULL, 
	std_unit VARCHAR(20) NOT NULL, 
	basket_weight FLOAT NOT NULL, 
	PRIMARY KEY (commodity_id), 
	UNIQUE (commodity_name)
);


CREATE TABLE markets (
	market_id SERIAL NOT NULL, 
	market_name VARCHAR(150) NOT NULL, 
	district VARCHAR(100), 
	state VARCHAR(100) NOT NULL, 
	latitude FLOAT, 
	longitude FLOAT, 
	PRIMARY KEY (market_id), 
	UNIQUE (market_name)
);


CREATE TABLE pipeline_runs (
	run_id SERIAL NOT NULL, 
	source_name VARCHAR(100) NOT NULL, 
	file_name VARCHAR(200) NOT NULL, 
	engine VARCHAR(30) NOT NULL, 
	records_ingested INTEGER NOT NULL, 
	records_valid INTEGER NOT NULL, 
	records_quarantined INTEGER NOT NULL, 
	duplicates_removed INTEGER NOT NULL, 
	records_loaded INTEGER NOT NULL, 
	duration_s FLOAT NOT NULL, 
	throughput_rps FLOAT NOT NULL, 
	stage_json TEXT NOT NULL, 
	quarantine_json TEXT NOT NULL, 
	started_at TIMESTAMP WITHOUT TIME ZONE NOT NULL, 
	PRIMARY KEY (run_id)
);


CREATE TABLE weather_records (
	weather_id SERIAL NOT NULL, 
	location VARCHAR(100) NOT NULL, 
	observation_date DATE NOT NULL, 
	rainfall_mm FLOAT, 
	temperature_c FLOAT, 
	source_name VARCHAR(100) NOT NULL, 
	PRIMARY KEY (weather_id)
);

CREATE INDEX ix_weather ON weather_records (location, observation_date);

CREATE TABLE alerts (
	alert_id SERIAL NOT NULL, 
	commodity_id INTEGER NOT NULL, 
	market_id INTEGER NOT NULL, 
	price_type VARCHAR(20) NOT NULL, 
	observation_date DATE NOT NULL, 
	alert_type VARCHAR(80) NOT NULL, 
	direction VARCHAR(10) NOT NULL, 
	observed_value FLOAT NOT NULL, 
	baseline FLOAT NOT NULL, 
	pct_change FLOAT, 
	zscore FLOAT, 
	severity VARCHAR(10) NOT NULL, 
	status VARCHAR(20) NOT NULL, 
	source_name VARCHAR(100) NOT NULL, 
	source_record_id VARCHAR(120), 
	created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL, 
	PRIMARY KEY (alert_id), 
	FOREIGN KEY(commodity_id) REFERENCES commodities (commodity_id), 
	FOREIGN KEY(market_id) REFERENCES markets (market_id)
);

CREATE INDEX ix_alert_date ON alerts (observation_date);

CREATE TABLE forecasts (
	forecast_id SERIAL NOT NULL, 
	run_id INTEGER NOT NULL, 
	commodity_id INTEGER NOT NULL, 
	market_id INTEGER, 
	price_type VARCHAR(20) NOT NULL, 
	forecast_date DATE NOT NULL, 
	predicted_price FLOAT NOT NULL, 
	lower_bound FLOAT NOT NULL, 
	upper_bound FLOAT NOT NULL, 
	model_name VARCHAR(100) NOT NULL, 
	model_version VARCHAR(50) NOT NULL, 
	PRIMARY KEY (forecast_id), 
	FOREIGN KEY(commodity_id) REFERENCES commodities (commodity_id), 
	FOREIGN KEY(market_id) REFERENCES markets (market_id)
);

CREATE INDEX ix_forecasts_run_id ON forecasts (run_id);

CREATE TABLE model_runs (
	run_id SERIAL NOT NULL, 
	commodity_id INTEGER NOT NULL, 
	market_id INTEGER, 
	price_type VARCHAR(20) NOT NULL, 
	horizon INTEGER NOT NULL, 
	best_model VARCHAR(100) NOT NULL, 
	model_version VARCHAR(50) NOT NULL, 
	train_start DATE NOT NULL, 
	train_end DATE NOT NULL, 
	metrics_json TEXT NOT NULL, 
	created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL, 
	PRIMARY KEY (run_id), 
	FOREIGN KEY(commodity_id) REFERENCES commodities (commodity_id), 
	FOREIGN KEY(market_id) REFERENCES markets (market_id)
);


CREATE TABLE price_records (
	record_id SERIAL NOT NULL, 
	commodity_id INTEGER NOT NULL, 
	market_id INTEGER NOT NULL, 
	observation_date DATE NOT NULL, 
	price_type VARCHAR(20) NOT NULL, 
	variety VARCHAR(100) NOT NULL, 
	min_price FLOAT, 
	max_price FLOAT, 
	modal_price FLOAT, 
	unit VARCHAR(30) NOT NULL, 
	std_min FLOAT, 
	std_max FLOAT, 
	std_modal FLOAT, 
	std_unit VARCHAR(20) NOT NULL, 
	arrival_quantity FLOAT, 
	source_name VARCHAR(100) NOT NULL, 
	source_record_id VARCHAR(120), 
	quality_flag VARCHAR(30) NOT NULL, 
	collected_at TIMESTAMP WITHOUT TIME ZONE NOT NULL, 
	PRIMARY KEY (record_id), 
	CONSTRAINT uq_price_key UNIQUE (source_name, market_id, commodity_id, variety, observation_date, price_type), 
	FOREIGN KEY(commodity_id) REFERENCES commodities (commodity_id), 
	FOREIGN KEY(market_id) REFERENCES markets (market_id)
);

CREATE INDEX ix_price_main ON price_records (commodity_id, price_type, observation_date);
CREATE INDEX ix_price_market ON price_records (market_id, commodity_id, price_type, observation_date);
