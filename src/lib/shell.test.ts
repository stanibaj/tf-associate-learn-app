import { describe, expect, it } from 'vitest';
import { detectOs, folderCommands, pluginCacheCommand, starterCommand } from './shell';

describe('folderCommands', () => {
  it('makes and enters ~/tf-practice/<id> on Linux and macOS', () => {
    const c = folderCommands('unix', 'E3.1', 'E3.1-docker-tfx-k7q2x.zip');
    expect(c.makeFolder).toBe('mkdir -p ~/tf-practice/E3.1 && cd ~/tf-practice/E3.1');
    expect(c.unzip).toBe('unzip -o ~/Downloads/E3.1-docker-tfx-k7q2x.zip -d .');
  });
  it('does the same in PowerShell on Windows', () => {
    const c = folderCommands('windows', 'E3.1', 'E3.1-docker-tfx-k7q2x.zip');
    expect(c.makeFolder).toBe('New-Item -ItemType Directory -Force "$HOME\\tf-practice\\E3.1" | Out-Null; Set-Location "$HOME\\tf-practice\\E3.1"');
    expect(c.unzip).toBe('Expand-Archive -Force "$HOME\\Downloads\\E3.1-docker-tfx-k7q2x.zip" -DestinationPath .');
  });
  it('refuses ids that are not safe in a shell command', () => {
    expect(() => folderCommands('unix', 'E3.1; rm -rf ~', 'x.zip')).toThrow();
    expect(() => folderCommands('unix', 'E3.1', 'x $(id).zip')).toThrow();
  });
});

describe('starterCommand', () => {
  const at = { origin: 'https://tf.example.com', exerciseId: 'E3.1', provider: 'docker', token: 'tfx-k7q2x' };
  it('makes the folder, downloads and unpacks in one line on Linux and macOS', () => {
    expect(starterCommand('unix', at)).toBe('mkdir -p ~/tf-practice/E3.1 && cd ~/tf-practice/E3.1 && curl -fsSL https://tf.example.com/starter/tfx-k7q2x/E3.1-docker.tar | tar -xf -');
  });
  it('does the same in PowerShell, through a file because PowerShell 5.1 corrupts binary pipes', () => {
    expect(starterCommand('windows', at)).toBe(
      '$d = "$HOME\\tf-practice\\E3.1"; New-Item -ItemType Directory -Force $d | Out-Null; Set-Location $d; curl.exe -fsSLo starter.tar https://tf.example.com/starter/tfx-k7q2x/E3.1-docker.tar; if ($?) { tar.exe -xf starter.tar; Remove-Item starter.tar }',
    );
  });
  it('accepts a port and refuses anything unsafe in a shell command', () => {
    expect(starterCommand('unix', { ...at, origin: 'http://127.0.0.1:8080' })).toContain('http://127.0.0.1:8080/starter/');
    expect(() => starterCommand('unix', { ...at, origin: 'https://x.com/$(id)' })).toThrow();
    expect(() => starterCommand('unix', { ...at, token: 'a;b' })).toThrow();
    expect(() => starterCommand('unix', { ...at, provider: '$(id)' })).toThrow();
  });
});

describe('pluginCacheCommand', () => {
  it('sets TF_PLUGIN_CACHE_DIR persistently', () => {
    expect(pluginCacheCommand('unix')).toBe(`mkdir -p ~/.terraform.d/plugin-cache && echo 'export TF_PLUGIN_CACHE_DIR="$HOME/.terraform.d/plugin-cache"' >> ~/.bashrc`);
    expect(pluginCacheCommand('windows')).toBe('New-Item -ItemType Directory -Force "$env:APPDATA\\terraform.d\\plugin-cache" | Out-Null; setx TF_PLUGIN_CACHE_DIR "$env:APPDATA\\terraform.d\\plugin-cache"');
  });
});

describe('detectOs', () => {
  it('detects Windows from the user agent and defaults to unix', () => {
    expect(detectOs('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toBe('windows');
    expect(detectOs('Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0)')).toBe('unix');
    expect(detectOs('Mozilla/5.0 (X11; Linux x86_64)')).toBe('unix');
  });
});
