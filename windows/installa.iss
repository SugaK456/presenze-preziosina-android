; Installazione per il solo utente: non serve l'amministratore.
[Setup]
AppId={{6C1E6E52-0D3A-4B2B-9C5E-205205205205}
AppName=Presenze Preziosina
AppVersion=1.0.0
AppPublisher=Residenza Universitaria Preziosina
DefaultDirName={localappdata}\Programs\Presenze Preziosina
DisableProgramGroupPage=yes
DisableDirPage=yes
PrivilegesRequired=lowest
ArchitecturesInstallIn64BitMode=x64compatible
OutputDir=uscita
OutputBaseFilename=Presenze-Preziosina-Setup
SetupIconFile=presenze.ico
UninstallDisplayIcon={app}\Presenze.exe
WizardStyle=modern
Compression=lzma2
SolidCompression=yes
CloseApplications=yes

[Languages]
Name: "it"; MessagesFile: "compiler:Languages\Italian.isl"

[Tasks]
Name: "desktop"; Description: "{cm:CreateDesktopIcon}"

[Files]
Source: "app\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs
Source: "MicrosoftEdgeWebview2Setup.exe"; DestDir: "{tmp}"; Flags: deleteafterinstall; Check: MancaWebView2

[Icons]
Name: "{autoprograms}\Presenze Preziosina"; Filename: "{app}\Presenze.exe"
Name: "{autodesktop}\Presenze Preziosina"; Filename: "{app}\Presenze.exe"; Tasks: desktop

[Run]
Filename: "{tmp}\MicrosoftEdgeWebview2Setup.exe"; Parameters: "/silent /install"; StatusMsg: "Installo il componente Microsoft WebView2..."; Check: MancaWebView2
Filename: "{app}\Presenze.exe"; Description: "{cm:LaunchProgram,Presenze Preziosina}"; Flags: nowait postinstall skipifsilent

[UninstallDelete]
; anche i dati salvati: elenco in cache e accesso
Type: filesandordirs; Name: "{localappdata}\PresenzePreziosina"

[Code]
const K = 'Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}';
function Versione(R: Integer; S: String): Boolean;
var V: String;
begin
  Result := RegQueryStringValue(R, S, 'pv', V) and (V <> '') and (V <> '0.0.0.0');
end;
function MancaWebView2: Boolean;
begin
  Result := not (Versione(HKLM, 'SOFTWARE\WOW6432Node\' + K) or Versione(HKLM, 'SOFTWARE\' + K) or Versione(HKCU, 'Software\' + K));
end;
