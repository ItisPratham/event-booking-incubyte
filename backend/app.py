from fastapi import FastAPI

from routes import auth_routes, booking_routes, event_routes

app = FastAPI(title="Event Booking", debug=False)
app.include_router(auth_routes.router)
app.include_router(event_routes.router)
app.include_router(booking_routes.router)
