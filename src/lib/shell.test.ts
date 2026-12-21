import { describe, expect, it } from 'vitest';
import { detectOs, folderCommands, pluginCacheCommand } from './shell';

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
