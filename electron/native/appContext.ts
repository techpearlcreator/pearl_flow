import path from 'node:path';
import type { ActiveAppContext, ToneMode } from '../shared/types';

interface AppRule {
  pattern: RegExp;
  appName: string;
  category: ActiveAppContext['category'];
  suggestedTone: ToneMode;
}

const PROCESS_RULES: AppRule[] = [
  // AI Coding / IDEs (Natural English prompts or code — clean default, user-configurable)
  { pattern: /^antigravity(\.exe)?$/i, appName: 'Antigravity', category: 'code', suggestedTone: 'clean' },
  { pattern: /^cursor(\.exe)?$/i, appName: 'Cursor', category: 'code', suggestedTone: 'clean' },
  { pattern: /^windsurf(\.exe)?$/i, appName: 'Windsurf', category: 'code', suggestedTone: 'clean' },
  { pattern: /^code(\.exe)?$/i, appName: 'VS Code', category: 'code', suggestedTone: 'clean' },

  // Terminals & Shells
  { pattern: /^(windowsterminal|wt|powershell|pwsh|cmd|alacritty|wezterm-gui|warp|iterm2|terminal)(\.exe)?$/i, appName: 'Terminal', category: 'code', suggestedTone: 'code' },

  // Chat & Messaging
  { pattern: /^slack(\.exe)?$/i, appName: 'Slack', category: 'chat', suggestedTone: 'chat' },
  { pattern: /^discord(\.exe)?$/i, appName: 'Discord', category: 'chat', suggestedTone: 'chat' },
  { pattern: /^(ms-teams|teams)(\.exe)?$/i, appName: 'Microsoft Teams', category: 'chat', suggestedTone: 'chat' },
  { pattern: /^whatsapp(\.exe)?$/i, appName: 'WhatsApp', category: 'chat', suggestedTone: 'chat' },
  { pattern: /^telegram(\.exe)?$/i, appName: 'Telegram', category: 'chat', suggestedTone: 'chat' },
  { pattern: /^signal(\.exe)?$/i, appName: 'Signal', category: 'chat', suggestedTone: 'chat' },
  { pattern: /^messages$/i, appName: 'Messages', category: 'chat', suggestedTone: 'chat' },

  // Email Clients
  { pattern: /^(olk|outlook)(\.exe)?$/i, appName: 'Outlook', category: 'email', suggestedTone: 'email' },
  { pattern: /^thunderbird(\.exe)?$/i, appName: 'Thunderbird', category: 'email', suggestedTone: 'email' },
  { pattern: /^mail$/i, appName: 'Apple Mail', category: 'email', suggestedTone: 'email' },

  // Documents & Notes
  { pattern: /^notion(\.exe)?$/i, appName: 'Notion', category: 'document', suggestedTone: 'clean' },
  { pattern: /^obsidian(\.exe)?$/i, appName: 'Obsidian', category: 'document', suggestedTone: 'clean' },
  { pattern: /^winword(\.exe)?$/i, appName: 'Microsoft Word', category: 'document', suggestedTone: 'clean' },
  { pattern: /^notepad(\+\+)?(\.exe)?$/i, appName: 'Notepad', category: 'document', suggestedTone: 'clean' },

  // Browsers (refined further by windowTitle)
  { pattern: /^chrome(\.exe)?$/i, appName: 'Chrome', category: 'browser', suggestedTone: 'clean' },
  { pattern: /^msedge(\.exe)?$/i, appName: 'Microsoft Edge', category: 'browser', suggestedTone: 'clean' },
  { pattern: /^brave(\.exe)?$/i, appName: 'Brave', category: 'browser', suggestedTone: 'clean' },
  { pattern: /^firefox(\.exe)?$/i, appName: 'Firefox', category: 'browser', suggestedTone: 'clean' },
  { pattern: /^arc(\.exe)?$/i, appName: 'Arc', category: 'browser', suggestedTone: 'clean' },
  { pattern: /^safari$/i, appName: 'Safari', category: 'browser', suggestedTone: 'clean' },
];

const BROWSER_TITLE_RULES: Array<{
  pattern: RegExp;
  appName: string;
  category: ActiveAppContext['category'];
  suggestedTone: ToneMode;
}> = [
  { pattern: /\b(gmail|inbox|outlook|proton\s*mail|yahoo\s*mail|compose)\b/i, appName: 'Webmail', category: 'email', suggestedTone: 'email' },
  { pattern: /\b(slack|discord|whatsapp|telegram|messenger|teams|google chat)\b/i, appName: 'Web Chat', category: 'chat', suggestedTone: 'chat' },
  { pattern: /\b(github|gitlab|stackoverflow|codepen|codesandbox)\b/i, appName: 'Developer Web', category: 'code', suggestedTone: 'clean' },
  { pattern: /\b(google docs|notion|confluence|quip)\b/i, appName: 'Docs', category: 'document', suggestedTone: 'clean' },
];

function cleanExecutableDisplayName(exeName: string): string {
  const base = exeName.replace(/\.exe$/i, '').trim();
  if (!base) return 'Active App';
  return base.charAt(0).toUpperCase() + base.slice(1);
}

export function classifyActiveApp(params: {
  exePathOrName: string;
  windowTitle: string;
  pid: number;
  currentPid: number;
}): ActiveAppContext {
  const processName = params.exePathOrName
    ? path.basename(params.exePathOrName)
    : '';
  const title = (params.windowTitle || '').trim();
  const isPearlflow =
    params.pid === params.currentPid ||
    /^pearlflow(\.exe)?$/i.test(processName) ||
    title.startsWith('Pearlflow');

  if (isPearlflow) {
    return {
      processName: processName || 'Pearlflow',
      appName: 'Pearlflow',
      windowTitle: title,
      category: 'general',
      suggestedTone: 'clean',
      isPearlflow: true,
      pid: params.pid,
      capturedAt: Date.now(),
    };
  }

  for (const rule of PROCESS_RULES) {
    if (rule.pattern.test(processName)) {
      if (rule.category === 'browser' && title) {
        for (const titleRule of BROWSER_TITLE_RULES) {
          if (titleRule.pattern.test(title)) {
            return {
              processName,
              appName: `${titleRule.appName} (${rule.appName})`,
              windowTitle: title,
              category: titleRule.category,
              suggestedTone: titleRule.suggestedTone,
              isPearlflow: false,
              pid: params.pid,
              capturedAt: Date.now(),
            };
          }
        }
      }

      // Check VS Code / Antigravity title for terminal context
      if (
        (rule.appName === 'VS Code' || rule.appName === 'Cursor' || rule.appName === 'Antigravity') &&
        /\b(bash|powershell|zsh|terminal)\b/i.test(title)
      ) {
        return {
          processName,
          appName: rule.appName,
          windowTitle: title,
          category: 'code',
          suggestedTone: 'clean',
          isPearlflow: false,
          pid: params.pid,
          capturedAt: Date.now(),
        };
      }

      return {
        processName,
        appName: rule.appName,
        windowTitle: title,
        category: rule.category,
        suggestedTone: rule.suggestedTone,
        isPearlflow: false,
        pid: params.pid,
        capturedAt: Date.now(),
      };
    }
  }

  return {
    processName,
    appName: cleanExecutableDisplayName(processName),
    windowTitle: title,
    category: 'general',
    suggestedTone: 'clean',
    isPearlflow: false,
    pid: params.pid,
    capturedAt: Date.now(),
  };
}
