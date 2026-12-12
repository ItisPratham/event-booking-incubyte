"""Isolated API process for Playwright, using a unique schema per run."""

import os
from uuid import uuid4

import uvicorn
from dotenv import load_dotenv
from sqlalchemy import create_engine
from sqlalchemy.engine import make_url
from sqlalchemy.orm import Session
from sqlalchemy.schema import CreateSchema, DropSchema


def main():
    load_dotenv()
    url = make_url(os.environ["TEST_DATABASE_URL"])
    if not url.database.endswith("_test"):
        raise RuntimeError("Browser tests require a dedicated *_test database")
    schema = "browser_" + uuid4().hex
    engine = create_engine(url)
    with engine.begin() as conn:
        conn.execute(CreateSchema(schema))
    try:
        url = url.update_query_dict({"options": f"-csearch_path={schema}"})
        os.environ["DATABASE_URL"] = url.render_as_string(hide_password=False)
        os.environ["ADMIN_PASSWORD"] = "browser-test-only"
        from app import app
        from database import Base
        from database import engine as test_engine
        from seed import seed

        Base.metadata.create_all(test_engine)
        with Session(test_engine) as db:
            seed(db)
        uvicorn.run(app, port=8312, log_level="warning")
    finally:
        with engine.begin() as conn:
            conn.execute(DropSchema(schema, cascade=True))


if __name__ == "__main__":
    main()
