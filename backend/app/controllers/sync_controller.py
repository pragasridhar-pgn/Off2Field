from ..services.sync_service import get_sync_status, process_sync_push


def sync_status_controller() -> dict:
    return get_sync_status()


def sync_push_controller(items: list, user_id: str | None, device_id: str | None, strategy: str) -> dict:
    return process_sync_push(items, user_id=user_id, device_id=device_id, strategy=strategy)  # type: ignore[arg-type]
