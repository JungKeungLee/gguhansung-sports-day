import Phaser from 'phaser';

/**
 * Phaser 3.90 installs a permanent document listener in Game.start().
 * Each race owns a new game, so scope visibility and focus to that game's lifetime.
 * Keep the post-boot and frame-loop order in sync when upgrading Phaser.
 */
export class RaceGame extends Phaser.Game {
  declare isRunning: boolean;

  protected override start(): void {
    this.isRunning = true;
    this.config.postBoot(this);
    this.loop.start(this.step.bind(this));

    const listeners = new AbortController();
    const { signal } = listeners;
    const { HIDDEN, VISIBLE, FOCUS, BLUR, DESTROY } = Phaser.Core.Events;
    this.events.on(HIDDEN, this.onHidden, this);
    this.events.on(VISIBLE, this.onVisible, this);
    this.events.on(FOCUS, this.onFocus, this);
    this.events.on(BLUR, this.onBlur, this);
    this.events.once(DESTROY, () => listeners.abort());
    document.addEventListener('visibilitychange', () => {
      this.events.emit(document.hidden ? HIDDEN : VISIBLE);
    }, { signal });
    window.addEventListener('focus', () => this.events.emit(FOCUS), { signal });
    window.addEventListener('blur', () => this.events.emit(BLUR), { signal });
    if (this.config.autoFocus) window.focus();
  }
}
