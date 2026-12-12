from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from routes import auth_routes, booking_routes, event_routes

app = FastAPI(title="Event Booking", debug=False)
app.include_router(auth_routes.router)
app.include_router(event_routes.router)
app.include_router(booking_routes.router)


@app.exception_handler(RequestValidationError)
async def validation_error(request: Request, error: RequestValidationError):
    # FastAPI includes the raw input by default, which can contain passwords.
    details = [{key: item[key] for key in ("loc", "msg", "type")} for item in error.errors()]
    return JSONResponse(status_code=422, content={"detail": details})
