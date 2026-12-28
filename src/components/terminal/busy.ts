/** Whether a command is running in the terminal, without downloading the terminal to ask (session.ts answers). */
let check = () => false;

export const terminalBusy = (): boolean => check();
export const answerTerminalBusy = (answer: () => boolean): void => void (check = answer);
