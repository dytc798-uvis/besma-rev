"""Register the night-only job through Task Scheduler without changing PowerShell policy."""
from pathlib import Path
from datetime import datetime,timezone,timedelta
import json,shutil,sys
import win32com.client,win32api

ROOT=Path(r'D:\JSI\safety-workbench\tools\budget_standard')
STATE=Path(r'D:\JSI\safety-workbench\data\budget-standard')
NAME='JSI Safety Budget Standard Sync'
def main():
 ROOT.mkdir(parents=True,exist_ok=True);STATE.mkdir(parents=True,exist_ok=True)
 for name in ['snapshot.py','publish.py','install.py','README.md','requirements.txt']:
  src=Path(__file__).with_name(name);dest=ROOT/name
  if src.resolve()!=dest.resolve():shutil.copy2(src,dest)
 service=win32com.client.Dispatch('Schedule.Service');service.Connect();task=service.NewTask(0)
 task.RegistrationInfo.Description='Registered NAS safety-budget files only. Daily23:00 KST; retry within23:00-02:00; preserve the last valid snapshot.'
 user=win32api.GetUserNameEx(2);task.Principal.UserId=user;task.Principal.LogonType=3;task.Principal.RunLevel=0
 task.Settings.Enabled=True;task.Settings.StartWhenAvailable=False;task.Settings.MultipleInstances=2;task.Settings.ExecutionTimeLimit='PT20M';task.Settings.RestartCount=12;task.Settings.RestartInterval='PT5M'
 trigger=task.Triggers.Create(2);trigger.DaysInterval=1;trigger.Enabled=True;trigger.StartBoundary=datetime.now(timezone(timedelta(hours=9))).strftime('%Y-%m-%dT23:00:00+09:00')
 background_python=Path(sys.executable).with_name('pythonw.exe');assert background_python.is_file()
 action=task.Actions.Create(0);action.Path=str(background_python);action.Arguments='"'+str(ROOT/'publish.py')+'" --scheduled';action.WorkingDirectory=str(ROOT)
 registered=service.GetFolder('\\').RegisterTaskDefinition(NAME,task,6,user,None,3)
 actual=registered.Definition
 assert actual.Principal.RunLevel==0 and actual.Principal.LogonType==3 and not actual.Settings.StartWhenAvailable and actual.Settings.Enabled
 result={'task':NAME,'registered':True,'run_level':'Limited','logon_type':'Interactive','start_when_available':False,'start_boundary':actual.Triggers.Item(1).StartBoundary,'action':actual.Actions.Item(1).Arguments,'executable':actual.Actions.Item(1).Path,'console_window':False,'execution_policy_changed':False}
 (STATE/'task.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf-8');print(json.dumps(result,ensure_ascii=False))
if __name__=='__main__':main()
