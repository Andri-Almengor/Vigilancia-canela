[Setup]
AppId={{B535CD8C-BE59-48B9-A906-389F1100B628}
AppName=Vigilancia Canela
AppVersion=0.1.0
AppPublisher=Vigilancia Canela
DefaultDirName={localappdata}\VigilanciaCanela\Aplicacion
DefaultGroupName=Vigilancia Canela
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
OutputDir=installer
OutputBaseFilename=VigilanciaCanela-Setup-x64
SetupIconFile=..\..\public\icons\canela.ico
UninstallDisplayIcon={app}\VigilanciaCanela.exe
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
AppMutex=Local\VigilanciaCanela.Desktop.7f824a57
CloseApplications=no
RestartApplications=no
DisableProgramGroupPage=yes
UsePreviousAppDir=yes

[Languages]
Name: "spanish"; MessagesFile: "compiler:Languages\Spanish.isl"

[Tasks]
Name: "desktopicon"; Description: "Crear un acceso directo en el escritorio"; Flags: unchecked

[Files]
Source: "publish\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{userprograms}\Vigilancia Canela"; Filename: "{app}\VigilanciaCanela.exe"; WorkingDir: "{app}"
Name: "{userdesktop}\Vigilancia Canela"; Filename: "{app}\VigilanciaCanela.exe"; WorkingDir: "{app}"; Tasks: desktopicon

[Run]
Filename: "{app}\VigilanciaCanela.exe"; Description: "Abrir Vigilancia Canela"; Flags: postinstall nowait skipifsilent unchecked

[Code]
procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
var
  Existing: String;
begin
  if CurUninstallStep = usUninstall then
  begin
    // Remove only startup entries owned by this installation. Never touch another portable instance.
    if RegQueryStringValue(HKCU, 'Software\Microsoft\Windows\CurrentVersion\Run', 'VigilanciaCanela', Existing) then
      if CompareText(Existing, '"' + ExpandConstant('{app}\VigilanciaCanela.exe') + '"') = 0 then
        RegDeleteValue(HKCU, 'Software\Microsoft\Windows\CurrentVersion\Run', 'VigilanciaCanela');
    // Deliberately preserve the independent WebView2 profile and local consent.
    // No recursive deletion of the parent data directory.
  end;
end;
