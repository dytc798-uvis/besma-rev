"""Mirror BESMA scores into one authorized NAS workbook; never import Excel edits."""
from pathlib import Path
import argparse,copy,hashlib,json,os,shutil,subprocess,sys,tempfile,time,zipfile
import msvcrt
import openpyxl
import warnings
warnings.filterwarnings('ignore',message='wmf image format is not supported.*',category=UserWarning)

ROOT=Path(__file__).resolve().parent
WORKBOOK=Path(r'Z:\4. 안전보건관리실\006 안전보건경영[총괄]\반기보고\2026 하반기 중대재해처벌법 반기보고\4. 최종보고\2026 하반기 안전보건 종합점수표_20261202_연간수상가점반영.xlsx')
STATE=Path(r'D:\JSI\safety-workbench\data\scorebook-sync-2026')
FIELDS=['prior_year_grade','safety_cooperation','contractor_award','upload_delay','late_reporting','accident_concealment']

def workbook_open():
    return any(WORKBOOK.with_name('~$'+name).exists()for name in [WORKBOOK.name,WORKBOOK.name[2:]])

def sha(path):
    with Path(path).open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()

def write_json(path,value):
    temp=path.with_suffix('.tmp')
    temp.write_text(json.dumps(value,ensure_ascii=False,indent=2),'utf8');os.replace(temp,path)

def fetch():
    sys.path.insert(0,str(ROOT.parent/'monthly_collection'))
    from publish_server import verify,OPTIONS,HOST
    os.environ['PATH']=r'C:\Program Files\Git\usr\bin;'+os.environ['PATH']
    verify()
    p=subprocess.run(['ssh',*OPTIONS,HOST,"sudo -n -u besma sh -c 'cd /srv/besma/backend && .venv/bin/python -'"],
        input=(ROOT/'server_snapshot.py').read_text('utf8'),text=True,encoding='utf8',capture_output=True,timeout=65,creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
    if p.returncode:
        detail=(p.stderr.strip().splitlines()or ['no diagnostic text'])[-1]
        raise RuntimeError('SERVER_READ_FAILED exit='+str(p.returncode)+' '+detail[:300])
    result=json.loads(p.stdout);assert result['period']=='2026-H2'
    return result

def index_rows(sheet,column,sites):
    out={}
    for row in sheet:
        c=row[column-1]
        if c.value in sites:
            if c.value in out:raise ValueError('DUPLICATE_SITE_ROW')
            out[c.value]=c.row
    return out

def plan_changes(book,snapshot):
    annual={r['site']:r for r in snapshot['annual']};half={r['site']:r for r in snapshot['half']}
    main=book['종합점수표'];rows=index_rows(main,3,annual)
    if set(rows)!=set(annual):raise ValueError('ANNUAL_SITE_ROWS_CHANGED')
    changed={};managed={}
    def put(sheet,row,column,value):
        cell=book[sheet].cell(row,column);key=f'{sheet}!{cell.coordinate}'
        if cell.data_type=='f':raise ValueError('INPUT_CELL_BECAME_FORMULA:'+key)
        managed[key]=value
        if cell.value!=value:changed[key]=value
    for site,r in annual.items():
        row=rows[site]
        for col,key in enumerate(FIELDS,11):put('종합점수표',row,col,r['adjustments'].get(key))
        put('종합점수표',row,20,r['first_half'])
        period='상·하반기'if r['first_half']is not None and r['second_half']is not None else'하반기'if r['second_half']is not None else'상반기'if r['first_half']is not None or r['public_id']is None else'미평가'
        put('종합점수표',row,18,period)
    layouts={'report':('(하반기)중대재해처벌법 이행평가',2,4),
             'manager':('소장평가',2,4),'supervisor':('하반기관리감독자평가',1,6)}
    maps={k:index_rows(book[sn],column,half)for k,(sn,column,_)in layouts.items()}
    law=index_rows(book['(하반기)법령점검표'],2,half)
    monthly=index_rows(book['(하반기)월간보고실적'],2,half)
    overview=index_rows(book['현장평가 순위'],3,half)
    if any(set(m)!=set(half)for m in [*maps.values(),law,monthly,overview]):raise ValueError('HALF_YEAR_SITE_ROWS_CHANGED')
    for site,r in half.items():
        detail=snapshot['details'][r['public_id']]
        for kind,form in detail['forms'].items():
            values=form['values'];sn,_,start=layouts[kind];row=maps[kind][site]
            if kind=='supervisor':
                groups=[[0],[1,2],[3,4],[5,6],[7,8],[9],[10,11,12]]
                values=[sum(values[i]for i in g if values[i]is not None)if any(values[i]is not None for i in g)else None for g in groups]
            expected={'report':18,'manager':17,'supervisor':7}[kind]
            if len(values)!=expected:raise ValueError('CRITERIA_LAYOUT_CHANGED')
            for col,value in enumerate(values,start):put(sn,row,col,value)
        counts=r['scores'].get('law_counts')
        if counts and r['scores'].get('law') is not None:
            for col,key in [(3,'pass'),(4,'fail'),(5,'na')]:put('(하반기)법령점검표',law[site],col,counts[key])
        if detail['monthly']:
            slots=detail['monthly']['slots']
            if len(slots)!=21:raise ValueError('MONTHLY_LAYOUT_CHANGED')
            for col,slot in enumerate(slots,4):put('(하반기)월간보고실적',monthly[site],col,slot['value'])
            put('현장평가 순위',overview[site],19,f"{detail['monthly']['received']}/{detail['monthly']['required']}")
            put('종합점수표',rows[site],19,f"{detail['monthly']['received']}/{detail['monthly']['required']}")
        if r['scores']['total'] is not None:
            put('현장평가 순위',overview[site],18,r['state']+(' · 서명 완료'if r['signature_completed']else' · 서명전'))
    return changed,managed

def check_result(path,snapshot):
    b=openpyxl.load_workbook(path,read_only=True,data_only=True)
    try:
        annual={r['site']:r for r in snapshot['annual']};half={r['site']:r for r in snapshot['half']}
        for sn,data,col in [('종합점수표',annual,3),('현장평가 순위',half,3)]:
            for site,row in index_rows(b[sn],col,data).items():
                r=data[site];score=b[sn].cell(row,17).value;rank=b[sn].cell(row,2).value
                expected=r['annual_score']if sn=='종합점수표'else r['scores']['total']
                if not isinstance(score,(int,float)):score=None
                if expected!=score:raise ValueError('CALCULATED_SCORE_MISMATCH:'+site)
                if rank not in [r['rank'],None if r['rank']is None else r['rank'],'']:raise ValueError('RANK_MISMATCH:'+site)
        for s in b:
            for row in s:
                for c in row:
                    if c.data_type=='e':raise ValueError('FORMULA_ERROR')
    finally:b.close()

def update(snapshot,changes,render):
    import win32com.client
    original_hash=sha(WORKBOOK)
    candidate=STATE/'candidate.xlsx';backup=STATE/'previous.xlsx'
    shutil.copyfile(WORKBOOK,candidate)
    app=book=None
    try:
        app=win32com.client.DispatchEx('Excel.Application');app.Visible=False;app.DisplayAlerts=False
        app.AutomationSecurity=3;app.AskToUpdateLinks=False
        book=app.Workbooks.Open(str(candidate),UpdateLinks=0,ReadOnly=False,IgnoreReadOnlyRecommended=True)
        for key,value in changes.items():
            sn,addr=key.rsplit('!',1);book.Worksheets(sn).Range(addr).Value2=value
        app.CalculateFullRebuild()
        if render:book.Worksheets('종합점수표').ExportAsFixedFormat(0,str(STATE/'preview.pdf'))
        book.Save();book.Close(False);book=None
        book=app.Workbooks.Open(str(candidate),UpdateLinks=0,ReadOnly=True,IgnoreReadOnlyRecommended=True)
        book.Close(False);book=None
    finally:
        if book is not None:book.Close(False)
        if app is not None:app.Quit()
    # Compare every formula, value and format against the exact user-saved baseline.
    a=openpyxl.load_workbook(WORKBOOK);b=openpyxl.load_workbook(candidate)
    try:
        assert a.sheetnames==b.sheetnames
        actual={}
        for s,t in zip(a,b):
            assert str(s.merged_cells)==str(t.merged_cells)and s.print_area==t.print_area
            assert s.page_setup==t.page_setup and s.page_margins==t.page_margins
            for k,v in s.row_dimensions.items():assert v.height==t.row_dimensions[k].height
            for k,v in s.column_dimensions.items():assert v.width==t.column_dimensions[k].width
            for row in s:
                for c in row:
                    n=t[c.coordinate];key=s.title+'!'+c.coordinate
                    if c.value!=n.value:actual[key]=n.value
                    for attr in ['font','fill','border','alignment','number_format','protection']:
                        assert copy.copy(getattr(c,attr))==copy.copy(getattr(n,attr))
        assert actual==changes
    finally:a.close();b.close()
    with zipfile.ZipFile(WORKBOOK)as a,zipfile.ZipFile(candidate)as b:
        media=[n for n in a.namelist()if n.startswith('xl/media/')]
        assert all(a.read(n)==b.read(n)for n in media)
    check_result(candidate,snapshot)
    if sha(WORKBOOK)!=original_hash:raise ValueError('WORKBOOK_CHANGED_DURING_SYNC')
    if fetch()['version']!=snapshot['version']:raise ValueError('BESMA_CHANGED_DURING_SYNC')
    if workbook_open():raise ValueError('WORKBOOK_OPEN')
    shutil.copyfile(WORKBOOK,backup)
    # Existing shared workbook permissions and path remain unchanged.
    shutil.copyfile(candidate,WORKBOOK)
    if sha(WORKBOOK)!=sha(candidate):raise ValueError('NAS_WRITE_VERIFICATION_FAILED')
    candidate.unlink()
    return original_hash,sha(WORKBOOK)

def run(render=False):
    STATE.mkdir(parents=True,exist_ok=True)
    if not WORKBOOK.is_file():raise ValueError('WORKBOOK_UNAVAILABLE')
    if workbook_open():raise ValueError('WORKBOOK_OPEN')
    snapshot=fetch();book=openpyxl.load_workbook(WORKBOOK,data_only=False)
    try:
        changes,managed=plan_changes(book,snapshot)
        state_path=STATE/'state.json'
        previous=json.loads(state_path.read_text('utf8'))if state_path.exists()else None
        if previous:
            for key,value in changes.items():
                sn,addr=key.rsplit('!',1);current=book[sn][addr].value
                if key in previous['managed']and current!=previous['managed'][key]:raise ValueError('EXCEL_EDIT_CONFLICT:'+key)
    finally:book.close()
    before=after=sha(WORKBOOK)
    if changes:before,after=update(snapshot,changes,render)
    else:check_result(WORKBOOK,snapshot)
    write_json(STATE/'state.json',{'version':snapshot['version'],'workbook_sha256':after,'managed':managed})
    return {'passed':True,'status':'UPDATED'if changes else'CURRENT','changed_cells':list(changes),
        'workbook':str(WORKBOOK),'before_sha256':before,'sha256':after,'annual_rows':len(snapshot['annual']),
        'half_year_rows':len(snapshot['half']),'server_version':snapshot['version']}

if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--render',action='store_true');args=parser.parse_args()
    STATE.mkdir(parents=True,exist_ok=True)
    with (STATE/'sync.lock').open('a+b')as lock:
        lock.seek(0);lock.write(b'0');lock.flush();lock.seek(0)
        try:msvcrt.locking(lock.fileno(),msvcrt.LK_NBLCK,1)
        except OSError:sys.exit(0)
        try:
            try:result=run(args.render)
            except Exception as error:result={'passed':False,'status':'RETRY_REQUIRED','reason':type(error).__name__+': '+str(error),'workbook':str(WORKBOOK)}
            result['checked_at']=__import__('datetime').datetime.now(__import__('datetime').timezone.utc).isoformat()
            if not result['passed']:
                with (STATE/'failures.jsonl').open('a',encoding='utf8')as errors:
                    errors.write(json.dumps({'checked_at':result['checked_at'],'reason':result['reason']},ensure_ascii=False)+'\n')
            write_json(STATE/'status.json',result)
            print(json.dumps(result,ensure_ascii=False))
            if not result['passed']:sys.exit(1)
        finally:lock.seek(0);msvcrt.locking(lock.fileno(),msvcrt.LK_UNLCK,1)
