"""Read only the existing 2026 evaluation scores needed by the approved workbook."""
import os,json,hashlib
os.environ['BESMA_HALF_YEAR_REVIEWS_ENABLED']='1'
os.environ['BESMA_INSPECTION_REPORTS_ENABLED']='1'
from fastapi import Response
from app.core.database import SessionLocal
from app.modules.users.models import User
from app.modules.safety_features.team_schedule_models import TeamScheduleItem
from app.modules.half_year_reviews import routes,aggregate_scores
from app.modules.half_year_reviews.catalog import CATALOG,context_key
from app.modules.half_year_reviews.supervisor_group import project_data

with SessionLocal() as db:
    actor=db.get(User,96)
    assert actor and actor.is_active and actor.name=='정상익'
    aggregate=routes.aggregate_scores(db,actor,Response(),'2026-H2')
    ids={r['public_id'] for r in aggregate['items']}
    monthly=json.loads((routes.store().root/'aggregate-monthly-2026-H2.json').read_bytes())
    details={}
    for plan in db.query(TeamScheduleItem).filter(TeamScheduleItem.public_id.in_(ids)).all():
        key=context_key(plan,'2026-H2')
        data=project_data(routes.store().load(key)['data'])
        forms={}
        for kind in ['report','manager','supervisor']:
            snapshot,_=aggregate_scores.saved(data,kind)
            if snapshot:
                answers=snapshot.get('data',{}).get('answers',{})
                forms[kind]={'values':[aggregate_scores.points(q,answers.get(q['id'],{}).get('value'))
                    for q in CATALOG['forms'][kind]['criteria']]}
        details[plan.public_id]={'forms':forms,'monthly':monthly['sites'].get(key)}
    # Reasons, evidence files, personal notes and contact information are not exported.
    annual=[]
    for row in aggregate['annual']['items']:
        annual.append({k:row[k] for k in ['site','public_id','first_half','second_half','annual_score','rank','periods']}
            |{'adjustments':{x['key']:x['value'] for x in row['adjustments']['items']}})
    half=[]
    for row in aggregate['items']:
        half.append({k:row[k] for k in ['site','public_id','scores','rank','state','signature_state','signature_completed']})
    result={'period':'2026-H2','annual':annual,'half':half,'details':details}
    result['version']=hashlib.sha256(json.dumps(result,sort_keys=True,ensure_ascii=False).encode()).hexdigest()
    print(json.dumps(result,ensure_ascii=False))
