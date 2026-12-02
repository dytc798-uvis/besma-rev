"""Register the current user's limited, interactive scorebook refresh task."""
from pathlib import Path
from datetime import datetime,timedelta
import json,os
import win32com.client

name='JSI BESMA Scorebook Sync 2026'
root=Path(r'D:\JSI\safety-workbench\tools\scorebook_sync')
python=Path(r'C:\Users\user\AppData\Local\Programs\Python\Python312\pythonw.exe')
assert python.is_file()and(root/'sync.py').is_file()
service=win32com.client.Dispatch('Schedule.Service');service.Connect();folder=service.GetFolder('\\')
if any(t.Name==name for t in folder.GetTasks(0)):raise RuntimeError('TASK_ALREADY_EXISTS_REVIEW_REQUIRED')
task=service.NewTask(0);task.RegistrationInfo.Description='BESMA 2026 종합평가 저장값을 지정 NAS 종합점수표에 반영. 서버 수정·발송 없음.'
task.Principal.UserId=os.environ['USERDOMAIN']+'\\'+os.environ['USERNAME']
task.Principal.LogonType=3;task.Principal.RunLevel=0
task.Settings.Enabled=True;task.Settings.StartWhenAvailable=True;task.Settings.MultipleInstances=2
task.Settings.DisallowStartIfOnBatteries=False;task.Settings.StopIfGoingOnBatteries=False
task.Settings.ExecutionTimeLimit='PT3M'
trigger=task.Triggers.Create(2);trigger.DaysInterval=1
start=datetime.now().replace(hour=23,minute=0,second=0,microsecond=0)
if start<=datetime.now():start+=timedelta(days=1)
trigger.StartBoundary=start.isoformat(timespec='seconds');trigger.Enabled=True
action=task.Actions.Create(0);action.Path=str(python);action.Arguments='"'+str(root/'sync.py')+'"';action.WorkingDirectory=str(root)
registered=folder.RegisterTaskDefinition(name,task,2,task.Principal.UserId,None,3)
print(json.dumps({'task':name,'registered':True,'interactive_current_user':True,'run_level':'limited','daily_at':'23:00'}))
