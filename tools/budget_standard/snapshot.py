"""Read only the registered NAS budget sources; never rewrite a workbook."""
from pathlib import Path
from decimal import Decimal,ROUND_HALF_UP
from datetime import datetime,timezone
import hashlib,json,shutil,sys,time,zipfile,re
import openpyxl

ROOT=Path(r'Z:\4. 안전보건관리실\006 안전보건경영[총괄]\안전보건예산')
ROWS=[9,12,14,16,18,20,22,24,26]
FILES=[('annual','사용실적','2026 본사 안전보건 예산 집행 계획 및 실적_월별상세.xlsx',None),('month-10','월별실적표','2026 본사 안전보건예산 사용내역서_10월.xlsx',10),('month-11','월별실적표','2026 본사 안전보건예산 사용내역서_11월.xlsx',11)]
def sha(raw):return hashlib.sha256(raw).hexdigest()
def money(value,scale=1):
 if value is None:return 0
 if type(value)not in (int,float):raise ValueError('금액 셀을 확인하세요.')
 return int((Decimal(str(value))*scale).quantize(Decimal('1'),rounding=ROUND_HALF_UP))
def stable(path):
 for _ in range(3):
  before=path.stat();raw=path.read_bytes();after=path.stat()
  if (before.st_size,before.st_mtime_ns)==(after.st_size,after.st_mtime_ns) and sha(path.read_bytes())==sha(raw) and zipfile.is_zipfile(path):return raw
  time.sleep(.5)
 raise ValueError('원본 저장이 끝난 뒤 다시 확인하세요.')
def prepare(target):
 target=Path(target);objects=target/'objects';objects.mkdir(parents=True,exist_ok=True)
 docs=[];registry=[];monthly={};wb=None
 selected=[FILES[0]]
 for p in ROOT.iterdir():
  match=re.fullmatch(r'2026 본사 안전보건예산 사용내역서_(\d{1,2})월\.xlsx',p.name)
  if p.is_file()and match and 1<=int(match[1])<=12:selected.append(('month-'+str(int(match[1])),'월별실적표',p.name,int(match[1])))
 selected=selected[:1]+sorted(selected[1:],key=lambda x:x[3]);assert len(selected)>1
 for ident,kind,name,month in selected:
  path=ROOT/name;raw=stable(path);digest=sha(raw);saved=objects/(digest+'.xlsx');saved.write_bytes(raw)
  book=openpyxl.load_workbook(saved,data_only=True)
  sheet=book['26년도 예산 집행 실적']if ident=='annual'else book['1. 갑지']
  layout={'sheets':book.sheetnames,'sheet':sheet.title,'merges':str(sheet.merged_cells),'print_area':str(sheet.print_area),'columns':{k:v.width for k,v in sheet.column_dimensions.items()},'rows':{str(k):v.height for k,v in sheet.row_dimensions.items()}}
  registry.append({'id':ident,'role':kind,'path':str(path),'sha256':digest,'size':len(raw),'month':month,'layout_sha256':sha(json.dumps(layout,ensure_ascii=False,sort_keys=True).encode()),'layout':layout})
  docs.append({'id':ident,'kind':kind,'name':name,'sha256':digest,'size':len(raw),'object':digest+'.xlsx','month':month})
  if ident=='annual':
   wb=book;annual=sheet
  else:
   rate_col=next(c for c in range(4,10) if '집행률'in str(sheet.cell(7,c).value))
   monthly[str(month)]=[{'name':str(sheet.cell(r,2).value).strip(),'budget':money(sheet.cell(r,4).value),'previous':money(sheet.cell(r,5).value),'actual':money(sheet.cell(r,6).value),'cumulative':money(sheet.cell(r,7).value),'rate':sheet.cell(r,rate_col).value}for r in range(8,17)]
 assert wb is not None and len(ROWS)==9
 categories=[{'name':str(annual.cell(r,2).value).strip(),'budget':money(annual.cell(r,5).value),'plans':[money(annual.cell(r,8+2*m).value,1000)for m in range(12)],'actuals':[money(annual.cell(r,9+2*m).value,1000)for m in range(12)]}for r in ROWS]
 assert sum(c['budget']for c in categories)==money(annual['E28'].value)
 latest=max(m for m in range(1,13)if any(c['actuals'][m-1]!=0 for c in categories))
 periods=[]
 for month in range(1,13):
  rows=[]
  for c in categories:
   actual=c['actuals'][month-1];cum=sum(c['actuals'][:month]);budget=c['budget']
   rows.append({'name':c['name'],'budget':budget,'previous':cum-actual,'actual':actual,'cumulative':cum,'balance':budget-cum,'rate':cum/budget if budget else None,'plan':c['plans'][month-1]})
  budget=sum(r['budget']for r in rows);cum=sum(r['cumulative']for r in rows)
  comparisons=[]
  if str(month)in monthly:
   for a,b in zip(rows,monthly[str(month)]):
    if a['actual']!=b['actual'] or a['cumulative']!=b['cumulative']:comparisons.append({'name':a['name'],'annual_actual':a['actual'],'monthly_actual':b['actual'],'difference':b['actual']-a['actual'],'annual_cumulative':a['cumulative'],'monthly_cumulative':b['cumulative']})
  periods.append({'month':month,'has_actual':month<=latest,'rows':rows,'total':{'budget':budget,'actual':sum(r['actual']for r in rows),'cumulative':cum,'balance':budget-cum,'rate':cum/budget},'monthly_rows':monthly.get(str(month)),'differences':comparisons})
 data={'schema':1,'year':2026,'checked_at':datetime.now(timezone.utc).isoformat(),'latest_month':latest,'documents':docs,'periods':periods,'standard':{'annual':'annual','monthly':'month-'+str(max(x[3]for x in selected[1:])),'scope':'NAS에 저장한 사용실적·월별실적 서식'}}
 (target/'snapshot.json').write_text(json.dumps(data,ensure_ascii=False,indent=2),encoding='utf-8')
 (target/'registry.json').write_text(json.dumps({'schema':1,'year':2026,'approved_scope':'layout_only','approved_by':'user instruction 2026-12-02','root':str(ROOT),'documents':registry,'rule':'서식만 재사용하며 과거 사용내역·금액·증빙·서명·승인을 새 실적으로 복사하지 않는다.'},ensure_ascii=False,indent=2),encoding='utf-8')
 for row in registry:assert sha(Path(row['path']).read_bytes())==row['sha256'],'원본 변경'
 return data
if __name__=='__main__':
 sys.stdout.reconfigure(encoding='utf-8')
 d=prepare(sys.argv[1]);print(json.dumps({'year':d['year'],'latest_month':d['latest_month'],'documents':len(d['documents']),'november':d['periods'][10]['total'],'differences':d['periods'][10]['differences']},ensure_ascii=False))
