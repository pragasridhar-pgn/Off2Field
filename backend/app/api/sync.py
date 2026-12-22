from fastapi import APIRouter

from ..controllers.sync_controller import sync_push_controller, sync_status_controller
from ..schemas.sync import SyncPushRequest

router = APIRouter(prefix="/sync", tags=["Sync"])


@router.get("/status")
def sync_status():
    return sync_status_controller()


@router.post("/push")
def sync_push(body: SyncPushRequest):
    return sync_push_controller(body.items, body.userId, body.deviceId, body.strategy)
