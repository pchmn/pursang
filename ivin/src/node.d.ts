// ivin gives plugins no Node types: these are the parts this plugin uses.
declare const process: { readonly env: Record<string, string | undefined> }

declare module "node:child_process" {
  interface Output {
    on(event: "data", listener: (chunk: { toString(): string }) => void): void
  }
  export interface ChildProcess {
    readonly stdout: Output
    readonly stderr: Output
    on(event: "error", listener: (error: Error) => void): void
    on(event: "exit", listener: (code: number | null, signal: string | null) => void): void
    kill(signal: "SIGTERM"): boolean
  }
  export function spawn(
    program: string,
    args: ReadonlyArray<string>,
    options: { readonly env: Record<string, string | undefined> },
  ): ChildProcess
}
