from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from starlette.requests import Request

from app.config.settings import settings
from app.core.database import init_db
from app.modules.auth.routes import router as auth_router
from app.modules.users.routes import router as users_router
from app.modules.sites.routes import router as sites_router
from app.modules.documents.routes import router as documents_router
from app.modules.approvals.routes import router as approvals_router
from app.modules.opinions.routes import router as opinions_router
from app.modules.dashboard.routes import router as dashboard_router
from app.modules.notifications.routes import router as notifications_router
from app.modules.document_settings.routes import router as document_settings_router
from app.modules.document_settings.routes import public_router as dynamic_menus_router
from app.modules.document_settings.routes import user_guide_shots_router
from app.modules.document_generation.routes import router as document_generation_router
from app.modules.document_explorer.routes import router as document_explorer_router
from app.modules.document_submissions.routes import router as document_submissions_ops_router
from app.modules.document_instances.routes import router as document_instances_router
from app.modules.workers.routes import router as workers_router
from app.modules.risk_library.routes import router as daily_work_plans_router
from app.modules.search.routes import router as search_router
from app.modules.law_registry.routes import router as law_registry_router
from app.modules.communications.routes import router as communications_router
from app.modules.notices.routes import router as notices_router
from app.modules.safety_policy_goals.routes import router as safety_policy_goals_router
from app.modules.safety_features.routes import router as safety_features_router
from app.modules.safety_features.team_schedule_routes import router as team_schedule_router
from app.modules.team_photos import router as team_photos_router
from app.modules.page_share import router as page_share_router
from app.modules.site_directory import router as site_directory_router
from app.modules.safety_features.team_personal_request_routes import router as team_personal_request_router
from app.modules.accidents.routes import router as accidents_router
from app.modules.functional_eval.routes import router as functional_eval_router
from app.modules.field_form_uploads.routes import router as field_form_uploads_router
from app.modules.safety_ledgers.routes import router as safety_ledgers_router
from app.modules.inspection_journals.routes import router as inspection_journals_router
from app.modules.work_plan_excel.routes import router as work_plan_excel_router
from app.modules.new_site_deployment.routes import router as new_site_deployment_router
from app.modules.pdf_signing.routes import router as pdf_signing_router
from app.modules.system_backup.routes import router as system_backup_router
from app.modules.coupang_mvp.routes import router as coupang_mvp_router
from app.modules.heat_stress.routes import router as heat_stress_router
from app.modules.weather.routes import router as weather_router
from app.modules.public_accident_cases.routes import router as public_accident_cases_router
from app.modules.worker_feedback.routes import router as worker_feedback_router
from app.modules.artifact_vault.routes import router as artifact_vault_router
from app.modules.collection_monitor.routes import router as collection_monitor_router
from app.modules.government_contact.routes import router as government_contact_router
from app.modules.worker_feedback.service import ensure_schema as ensure_worker_feedback_schema


_original_request_form = Request.form


def _patched_request_form(self, *, max_files=1000, max_fields=1000, max_part_size=settings.upload_max_part_size_bytes):
    # Starlette 버전에 따라 form() 시그니처가 달라 max_part_size를 받지 못할 수 있다.
    # 로그인(application/x-www-form-urlencoded)까지 깨지지 않도록 호환 경로를 둔다.
    try:
        return _original_request_form(
            self,
            max_files=max_files,
            max_fields=max_fields,
            max_part_size=max_part_size,
        )
    except TypeError:
        return _original_request_form(
            self,
            max_files=max_files,
            max_fields=max_fields,
        )


Request.form = _patched_request_form


def create_app() -> FastAPI:
    app = FastAPI(
        title="BESMA Local MVP Backend",
        version="0.1.0",
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_origin_regex=settings.cors_origin_regex,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    from app.modules.site_self_setup.routes import router as site_self_setup_router
    from app.modules.site_self_setup import communication
    app.include_router(site_self_setup_router)
    app.include_router(auth_router)
    app.include_router(users_router)
    app.include_router(sites_router)
    app.include_router(documents_router)
    app.include_router(approvals_router)
    app.include_router(opinions_router)
    app.include_router(dashboard_router)
    app.include_router(notifications_router)
    app.include_router(document_settings_router)
    app.include_router(dynamic_menus_router)
    app.include_router(user_guide_shots_router)
    app.include_router(document_generation_router)
    app.include_router(document_explorer_router)
    app.include_router(document_submissions_ops_router)
    app.include_router(document_instances_router)
    app.include_router(workers_router)
    app.include_router(daily_work_plans_router)
    app.include_router(search_router)
    app.include_router(law_registry_router)
    app.include_router(communications_router)
    app.include_router(notices_router)
    app.include_router(safety_policy_goals_router)
    app.include_router(safety_features_router)
    from app.modules.inspection_reports.routes import router as inspection_reports_router
    app.include_router(team_schedule_router)
    app.include_router(inspection_reports_router)
    from app.modules.half_year_reviews.routes import router as half_year_reviews_router
    app.include_router(half_year_reviews_router)
    app.include_router(team_photos_router)
    app.include_router(page_share_router)
    app.include_router(site_directory_router)
    from app.modules.workspace import router as workspace_router
    app.include_router(workspace_router)
    app.include_router(team_personal_request_router)
    app.include_router(accidents_router)
    app.include_router(functional_eval_router)
    app.include_router(field_form_uploads_router)
    app.include_router(safety_ledgers_router)
    app.include_router(inspection_journals_router)
    app.include_router(work_plan_excel_router)
    app.include_router(new_site_deployment_router)
    app.include_router(pdf_signing_router)
    app.include_router(system_backup_router)
    app.include_router(coupang_mvp_router)
    app.include_router(heat_stress_router)
    app.include_router(weather_router)
    app.include_router(public_accident_cases_router)
    app.include_router(worker_feedback_router)
    app.include_router(artifact_vault_router)
    app.include_router(collection_monitor_router)
    app.include_router(government_contact_router)

    @app.on_event("startup")
    async def on_startup() -> None:
        init_db()
        ensure_worker_feedback_schema()

    from app.modules.safety_budget_standard.routes import router as safety_budget_standard_router
    app.include_router(safety_budget_standard_router)

    @app.get("/health", tags=["system"])
    async def health_check() -> dict:
        return {"status": "ok"}

    return app


app = create_app()
