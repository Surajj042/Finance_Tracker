"""Router: AI financial reports (Feature 5) — generate, browse, export."""

from uuid import UUID

from fastapi import APIRouter, Depends, Response
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai import reports
from app.ai.rate_limit import enforce_ai_rate_limit
from app.core.security import AuthUser
from app.deps import get_current_user, get_db, get_read_db
from app.schemas.ai import ReportGenerateRequest

router = APIRouter(prefix="/ai", dependencies=[Depends(get_current_user)])


@router.post("/reports/generate", dependencies=[Depends(enforce_ai_rate_limit)])
async def generate(
    data: ReportGenerateRequest,
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    return await reports.generate_report(
        session, user.id, data.period_type, data.start_date, data.end_date
    )


@router.get("/reports")
async def list_reports(
    session: AsyncSession = Depends(get_read_db),
    user: AuthUser = Depends(get_current_user),
):
    return {"reports": await reports.list_reports(session, user.id)}


@router.get("/reports/{report_id}")
async def get_report(
    report_id: UUID,
    session: AsyncSession = Depends(get_read_db),
    user: AuthUser = Depends(get_current_user),
):
    report = await reports.get_report(session, user.id, report_id)
    return {
        "id": str(report.id),
        "title": report.title,
        "periodType": report.period_type,
        "periodStart": report.period_start.isoformat(),
        "periodEnd": report.period_end.isoformat(),
        "createdAt": report.created_at.isoformat() if report.created_at else None,
        "metrics": report.metrics,
        "content": report.content,
    }


@router.get("/reports/{report_id}/export")
async def export_report(
    report_id: UUID,
    format: str = "md",
    session: AsyncSession = Depends(get_read_db),
    user: AuthUser = Depends(get_current_user),
):
    report = await reports.get_report(session, user.id, report_id)
    if format == "pdf":
        pdf_bytes = reports.report_to_pdf(report.title, report.content)
        return Response(
            content=pdf_bytes,
            media_type="application/pdf",
            headers={"Content-Disposition": f'attachment; filename="{report_id}.pdf"'},
        )
    return Response(
        content=report.content,
        media_type="text/markdown",
        headers={"Content-Disposition": f'attachment; filename="{report_id}.md"'},
    )
