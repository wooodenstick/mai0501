' ---------------------------------------------------------------------------
' Launch MAI (mai0501) — starts the desktop cat hidden and detached from any
' terminal, so it keeps running until you exit it from the tray ("Exit MAI").
' Used by the "MAI (mai0501)" desktop shortcut.
' ---------------------------------------------------------------------------
Option Explicit

Dim fso, sh, appDir, electron
Set fso = CreateObject("Scripting.FileSystemObject")
Set sh = CreateObject("WScript.Shell")

' Folder this script lives in = project root (works wherever the project is)
appDir = fso.GetParentFolderName(WScript.ScriptFullName)
sh.CurrentDirectory = appDir
electron = appDir & "\node_modules\electron\dist\electron.exe"

If Not fso.FileExists(electron) Then
  MsgBox "Could not find Electron:" & vbCrLf & electron & vbCrLf & vbCrLf & _
         "Run 'npm install' in the project folder first.", 16, "MAI (mai0501)"
  WScript.Quit 1
End If

' Run style 0 = hidden window, False = don't wait (returns immediately)
sh.Run """" & electron & """ .", 0, False
