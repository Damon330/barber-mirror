CREATE TABLE shops (
	id VARCHAR NOT NULL, 
	name VARCHAR, 
	settings JSON, 
	PRIMARY KEY (id)
);

CREATE TABLE styles (
	id VARCHAR NOT NULL, 
	data JSON, 
	PRIMARY KEY (id)
);

CREATE TABLE devices (
	id VARCHAR NOT NULL, 
	shop VARCHAR NOT NULL, 
	token VARCHAR, 
	name VARCHAR, 
	enabled BOOLEAN, 
	PRIMARY KEY (id), 
	FOREIGN KEY(shop) REFERENCES shops (id) ON DELETE CASCADE
);

CREATE INDEX ix_devices_shop ON devices (shop);

CREATE TABLE events (
	id VARCHAR NOT NULL, 
	shop VARCHAR NOT NULL, 
	kind VARCHAR, 
	duration FLOAT, 
	cost FLOAT, 
	at BIGINT, 
	PRIMARY KEY (id), 
	FOREIGN KEY(shop) REFERENCES shops (id) ON DELETE CASCADE
);

CREATE INDEX ix_events_shop ON events (shop);

CREATE TABLE sessions (
	id VARCHAR NOT NULL, 
	shop VARCHAR NOT NULL, 
	device VARCHAR NOT NULL, 
	name VARCHAR, 
	token VARCHAR, 
	consent BIGINT, 
	expires BIGINT, 
	revision INTEGER, 
	demo BOOLEAN, 
	status VARCHAR, 
	PRIMARY KEY (id), 
	FOREIGN KEY(shop) REFERENCES shops (id) ON DELETE CASCADE, 
	FOREIGN KEY(device) REFERENCES devices (id) ON DELETE CASCADE
);

CREATE INDEX ix_sessions_device ON sessions (device);

CREATE INDEX ix_sessions_shop ON sessions (shop);

CREATE TABLE captures (
	id VARCHAR NOT NULL, 
	sid VARCHAR NOT NULL, 
	angle VARCHAR, 
	revision INTEGER, 
	key VARCHAR, 
	info JSON, 
	PRIMARY KEY (id), 
	UNIQUE (sid, angle), 
	FOREIGN KEY(sid) REFERENCES sessions (id) ON DELETE CASCADE
);

CREATE INDEX ix_captures_sid ON captures (sid);

CREATE TABLE jobs (
	id VARCHAR NOT NULL, 
	sid VARCHAR NOT NULL, 
	kind VARCHAR, 
	style VARCHAR, 
	revision INTEGER, 
	state VARCHAR, 
	progress INTEGER, 
	errors JSON, 
	started FLOAT, 
	finished FLOAT, 
	PRIMARY KEY (id), 
	FOREIGN KEY(sid) REFERENCES sessions (id) ON DELETE CASCADE
);

CREATE INDEX ix_jobs_sid ON jobs (sid);

CREATE TABLE selections (
	id VARCHAR NOT NULL, 
	sid VARCHAR NOT NULL, 
	style VARCHAR NOT NULL, 
	confirmed BIGINT, 
	override BOOLEAN, 
	PRIMARY KEY (id), 
	UNIQUE (sid), 
	FOREIGN KEY(sid) REFERENCES sessions (id) ON DELETE CASCADE, 
	FOREIGN KEY(style) REFERENCES styles (id) ON DELETE CASCADE
);

CREATE INDEX ix_selections_sid ON selections (sid);

CREATE INDEX ix_selections_style ON selections (style);

CREATE TABLE head_models (
	id VARCHAR NOT NULL, 
	sid VARCHAR NOT NULL, 
	job VARCHAR NOT NULL, 
	key VARCHAR, 
	quality JSON, 
	PRIMARY KEY (id), 
	FOREIGN KEY(sid) REFERENCES sessions (id) ON DELETE CASCADE, 
	FOREIGN KEY(job) REFERENCES jobs (id) ON DELETE CASCADE
);

CREATE INDEX ix_head_models_job ON head_models (job);

CREATE INDEX ix_head_models_sid ON head_models (sid);

CREATE TABLE previews (
	id VARCHAR NOT NULL, 
	sid VARCHAR NOT NULL, 
	job VARCHAR NOT NULL, 
	angle VARCHAR, 
	key VARCHAR, 
	version VARCHAR, 
	PRIMARY KEY (id), 
	FOREIGN KEY(sid) REFERENCES sessions (id) ON DELETE CASCADE, 
	FOREIGN KEY(job) REFERENCES jobs (id) ON DELETE CASCADE
);

CREATE INDEX ix_previews_job ON previews (job);

CREATE INDEX ix_previews_sid ON previews (sid);
