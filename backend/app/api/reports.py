from fastapi import APIRouter, Request

from ..controllers.report_controller import generate_report_controller, reports_summary_controller

router = APIRouter(prefix="/reports", tags=["Reports"])


@router.get("/summary")
def reports_summary():
    return reports_summary_controller()


@router.post("/generate")
async def generate_report(request: Request):
    body = await request.json()
    return generate_report_controller(body)
