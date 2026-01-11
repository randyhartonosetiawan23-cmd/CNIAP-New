from datetime import datetime, timedelta

import pytest
from app.domains.analytics.schemas.report_schema import (
    ReportFormat,
    ReportRequest,
    ReportType,
)
from app.domains.analytics.services.report_service import report_service
from app.domains.radius.models import RadAcct


@pytest.mark.asyncio
async def test_report_generation(db_session):
    # Setup Data
    username = "report_user"
    now = datetime.now()

    # 5 sessions, 100MB each
    for i in range(5):
        acct = RadAcct(
            radacctid=i + 1,
            acctsessionid=f"sess_{i}",
            acctuniqueid=f"u_{i}",
            username=username,
            nasipaddress="10.0.0.1",
            acctstarttime=now - timedelta(hours=i + 1),
            acctstoptime=now - timedelta(hours=i),
            acctsessiontime=3600,
            acctinputoctets=100 * 1024 * 1024,
            acctoutputoctets=100 * 1024 * 1024,
            calledstationid="A",
            callingstationid="B",
            nasportid="1",
            servicetype="Framed",
            framedprotocol="PPP",
        )
        db_session.add(acct)

    await db_session.commit()

    # Request Report
    req = ReportRequest(
        report_type=ReportType.DAILY,
        format=ReportFormat.PDF,
        start_date=now - timedelta(days=1),
        end_date=now + timedelta(days=1),
    )

    result = await report_service.generate_report(db_session, req)

    assert result.content_type == "application/pdf"
    assert len(result.data) > 0
    assert result.filename.startswith("report_")

    # Identify content?
    # PDF is binary, harder to check text without pdfminer.
    # But if len > 0, it means xhtml2pdf generated something.


@pytest.mark.asyncio
async def test_csv_generation(db_session):
    # Setup Data (reuse if fixture, but here inline)
    username = "csv_user"
    now = datetime.now()

    acct = RadAcct(
        radacctid=10,
        acctsessionid="csv_sess",
        acctuniqueid="u_csv",
        username=username,
        nasipaddress="1.1.1.1",
        acctstarttime=now,
        acctstoptime=now + timedelta(hours=1),
        acctsessiontime=3600,
        acctinputoctets=10 * 1024 * 1024,
        acctoutputoctets=10 * 1024 * 1024,
        calledstationid="A",
        callingstationid="B",
        nasportid="1",
        servicetype="Framed",
        framedprotocol="PPP",
    )
    db_session.add(acct)
    await db_session.commit()

    req = ReportRequest(
        report_type=ReportType.CUSTOM,
        format=ReportFormat.CSV,
        start_date=now - timedelta(hours=1),
        end_date=now + timedelta(hours=2),
    )

    result = await report_service.generate_report(db_session, req)

    assert result.content_type == "text/csv"
    content = result.data.decode("utf-8")
    assert "username,sessions,duration,download_mb,upload_mb,total_mb" in content
    assert "csv_user" in content
