Set WshShell = CreateObject("WScript.Shell")
WshShell.CurrentDirectory = "C:\Users\surendhar\OneDrive\Desktop\experiments\mai0501"
WshShell.Run """node_modules\electron\dist\electron.exe"" .", 0, False
