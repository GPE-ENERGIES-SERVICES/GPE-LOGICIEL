/** Downloads a file of the application, as a click on its link does. */
export function download(href: string) {
  const link = document.createElement("a");
  link.href = href;
  link.download = "";
  link.click();
}
