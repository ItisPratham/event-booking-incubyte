-- Alembic revision 2f8b9c14df23
CREATE TABLE events (
    id SERIAL NOT NULL,
    code VARCHAR NOT NULL,
    name VARCHAR NOT NULL,
    venue VARCHAR NOT NULL,
    category VARCHAR NOT NULL,
    starts_at TIMESTAMP WITH TIME ZONE NOT NULL,
    price_paise INTEGER NOT NULL,
    seats_available INTEGER NOT NULL,
    archived BOOLEAN NOT NULL,
    PRIMARY KEY (id),
    CHECK (price_paise >= 0),
    CHECK (seats_available >= 0),
    UNIQUE (code)
);

CREATE INDEX ix_events_starts_at ON events (starts_at);

CREATE TABLE users (
    id SERIAL NOT NULL,
    email VARCHAR NOT NULL,
    password_hash VARCHAR NOT NULL,
    role VARCHAR NOT NULL,
    PRIMARY KEY (id),
    UNIQUE (email)
);

CREATE TABLE bookings (
    id SERIAL NOT NULL,
    user_id INTEGER NOT NULL,
    event_id INTEGER NOT NULL,
    tickets INTEGER NOT NULL,
    total_paise BIGINT NOT NULL,
    booked_at TIMESTAMP WITH TIME ZONE NOT NULL,
    status VARCHAR NOT NULL,
    PRIMARY KEY (id),
    CHECK (status IN ('confirmed', 'cancelled')),
    CHECK (tickets > 0),
    CHECK (total_paise >= 0),
    FOREIGN KEY(event_id) REFERENCES events (id),
    FOREIGN KEY(user_id) REFERENCES users (id)
);

CREATE INDEX ix_bookings_event_id ON bookings (event_id);

CREATE INDEX ix_bookings_user_id ON bookings (user_id);

-- Alembic revision a1e38c7db620
ALTER TABLE bookings ADD COLUMN idempotency_key VARCHAR(128);

ALTER TABLE bookings ADD CONSTRAINT uq_booking_user_key UNIQUE (user_id, idempotency_key);

-- Alembic revision c08df71eb234
ALTER TABLE events ADD COLUMN version INTEGER DEFAULT '1' NOT NULL;
