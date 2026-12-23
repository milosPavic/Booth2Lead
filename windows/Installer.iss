[Setup]
AppId={{BCB85E72-75F9-462F-BCC9-3636FE6EF176}
AppName=Booth2Lead Kiosk
AppVersion=1.1
AppPublisher=Booth2Lead
PrivilegesRequired=lowest
DefaultDirName={localappdata}\Programs\Booth2Lead Kiosk
DefaultGroupName=Booth2Lead Kiosk
DisableProgramGroupPage=yes
DisableDirPage=yes
WizardStyle=modern
UninstallDisplayIcon={app}\Booth2Lead-Kiosk.exe
SetupIconFile=build\kiosk.ico
OutputDir=build
OutputBaseFilename=Booth2Lead-Kiosk-Setup
Compression=lzma2
SolidCompression=yes
CloseApplications=no
RestartApplications=no
[Tasks]
Name: "windowed"; Description: "Add a second desktop shortcut for sales staff (windowed mode)"; Flags: unchecked
Name: "separate"; Description: "Add a separate kiosk shortcut with its own shows and offline storage (Profile 2)"; Flags: unchecked
[Files]
Source: "build\Booth2Lead-Kiosk.exe"; DestDir: "{app}"; Flags: ignoreversion
[Icons]
Name: "{userdesktop}\Booth2Lead Kiosk"; Filename: "{app}\Booth2Lead-Kiosk.exe"; WorkingDir: "{app}"
Name: "{userdesktop}\Booth2Lead Windowed"; Filename: "{app}\Booth2Lead-Kiosk.exe"; Parameters: "--windowed"; WorkingDir: "{app}"; Tasks: windowed
Name: "{userdesktop}\Booth2Lead Kiosk - Profile 2"; Filename: "{app}\Booth2Lead-Kiosk.exe"; Parameters: "--profile=2"; WorkingDir: "{app}"; Tasks: separate
Name: "{userprograms}\Booth2Lead Kiosk"; Filename: "{app}\Booth2Lead-Kiosk.exe"; WorkingDir: "{app}"
[Run]
Filename: "{app}\Booth2Lead-Kiosk.exe"; Description: "Start Booth2Lead Kiosk in full screen"; Flags: postinstall nowait unchecked skipifsilent
