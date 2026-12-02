"""Register a hidden fixed button-request worker, without running a sync."""
from pathlib import Path
from datetime import datetime,timedelta
import os,json,win32com.client
root=Path(__file__).resolve().parent
python=Path(r'C:\Users\user\AppData\Local\Programs\Python\Python312\pythonw.exe')
assert python.is_file()and(root/'manual_worker.py').is_file()
name='JSI BESMA Scorebook Manual Requests'
service=win32com.client.Dispatch('Schedule.Service');service.Connect();folder=service.GetFolder('\\')
if any(t.Name==name for t in folder.GetTasks(0)):raise RuntimeError('TASK_ALREADY_EXISTS_REVIEW_REQUIRED')
task=service.NewTask(0);task.RegistrationInfo.Description='BESMA 종합점수표 버튼 요청만 처리. 요청 없으면 점수표 연동 안 함.'
task.Principal.UserId=os.environ['USERDOMAIN']+'\\'+os.environ['USERNAME'];task.Principal.LogonType=3;task.Principal.RunLevel=0
task.Settings.Enabled=True;task.Settings.Hidden=True;task.Settings.StartWhenAvailable=True;task.Settings.MultipleInstances=2
task.Settings.DisallowStartIfOnBatteries=False;task.Settings.StopIfGoingOnBatteries=False;task.Settings.ExecutionTimeLimit='PT6M'
trigger=task.Triggers.Create(1);trigger.StartBoundary=(datetime.now()+timedelta(minutes=1)).isoformat(timespec='seconds');trigger.Repetition.Interval='PT1M';trigger.Enabled=True
action=task.Actions.Create(0);action.Path=str(python);action.Arguments='-B "'+str(root/'manual_worker.py')+'"';action.WorkingDirectory=str(root)
folder.RegisterTaskDefinition(name,task,2,task.Principal.UserId,None,3)
print(json.dumps({'registered':True,'task':name,'hidden':True,'no_sync_without_request':True}))
