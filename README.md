# SideOS

SideOS is a free, open-source desktop workspace that brings your everyday computer tools together.

## Install SideOS

1. Download **SideOS Setup** from the [latest release](../../releases/latest).
2. Open the installer.
3. Launch SideOS from the Start menu.

No Node.js, Python, or .NET SDK installation is needed for normal use.

## Features

- Browser with tabs
- App launcher and App Dock
- Pinned workspaces
- Files and media browsing
- Text editor and terminal
- Performance dashboard
- Calculator and unit converter

## Develop SideOS

For contributors who want to run the source code, install Node.js and npm, then run

```sh
npm ci
npm start
```

### Build a Windows installer

On Windows, compile the App Dock helper if `app-dock.exe` is missing.

```powershell
& "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /target:exe /out:app-dock.exe app-dock.cs
npm run dist
```

The installer is written to `dist/`. Use `npm run bundle` for an unpacked build.

## License

SideOS is licensed under GPL-3.0-only. See [LICENSE](LICENSE).
