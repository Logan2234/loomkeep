interface WithWidgets {
  widgets: { id: string; config?: { text?: string } | null }[];
}

/** The page with the words of one of its notes replaced. */
export const withNote = <Page extends WithWidgets>(
  page: Page,
  id: string,
  text: string,
): Page => ({
  ...page,
  widgets: page.widgets.map((widget) =>
    widget.id === id
      ? { ...widget, config: { ...widget.config, text } }
      : widget,
  ),
});
