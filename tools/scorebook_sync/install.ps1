$ErrorActionPreference = 'Stop'
$taskName = 'JSI BESMA Scorebook Sync 2026'
$script = 'D:\JSI\safety-workbench\tools\scorebook_sync\sync.py'
$python = 'C:\Users\user\AppData\Local\Programs\Python\Python312\pythonw.exe'
if (!(Test-Path -LiteralPath $script) -or !(Test-Path -LiteralPath $python)) { throw 'SYNC_RUNTIME_NOT_FOUND' }
$existing = Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
if ($existing) { throw 'TASK_ALREADY_EXISTS_REVIEW_REQUIRED' }
$account = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name
$action = New-ScheduledTaskAction -Execute $python -Argument ('"' + $script + '"') -WorkingDirectory 'D:\JSI\safety-workbench\tools\scorebook_sync'
$trigger = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Minutes 1)
$principal = New-ScheduledTaskPrincipal -UserId $account -LogonType Interactive -RunLevel Limited
$settings = New-ScheduledTaskSettingsSet -MultipleInstances IgnoreNew -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Minutes 3) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $trigger -Principal $principal -Settings $settings -Description 'BESMA에 저장한 2026년 종합평가 점수와 연간 가감점을 지정 NAS 종합점수표에 반영. 원평가·서명·서버자료 변경 없음.' | Out-Null
Start-ScheduledTask -TaskName $taskName
Get-ScheduledTask -TaskName $taskName | Select-Object TaskName, State
