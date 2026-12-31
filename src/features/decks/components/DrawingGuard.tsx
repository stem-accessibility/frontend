// A drawing made from what was read must never take the review card down with it: if it can't be drawn, the card
// says so and everything else (the words, the table, the counts) keeps working.
import { Component, type ReactNode } from "react";

export default class DrawingGuard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    /* nothing to report: the message below is the whole story */
  }
  render() {
    return this.state.failed ? (
      <p className="deck-hint">This could not be drawn from what was read. The words and counts below still describe it.</p>
    ) : (
      this.props.children
    );
  }
}
