from fastapi import APIRouter
from ..controllers.health_controller import config_response, health_response, mongodb_status_response

router = APIRouter()


@router.get("/health")
def get_health():
    return health_response()


@router.get("/config")
def get_config():
    return config_response()


@router.get("/mongodb/status")
def get_mongodb_status():
    return mongodb_status_response()
