/**
 * The dashboard loaded again, as a browser's reload does it: the page from the start, everything asked of the server
 * again, and a new build taken where one is out. The menu's Reload and the "Nouride was updated" bar both do this one.
 * Where the shell's worker runs it answers from what the browser keeps, so it is quick from far away too.
 */
export const reloadPage = (): void => window.location.reload();
