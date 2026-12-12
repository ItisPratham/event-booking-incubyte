from fastapi import FastAPI

from routes import auth_routes

app = FastAPI(title="Event Booking", debug=False)
app.include_router(auth_routes.router)
