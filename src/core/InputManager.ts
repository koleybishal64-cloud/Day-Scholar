export class InputManager {
  private keys = new Set<string>();
  private justPressed = new Set<string>();
  private mouseDeltaX = 0;
  private mouseDeltaY = 0;
  private isDragging = false;
  private lastMouseX = 0;
  private lastMouseY = 0;
  private canvas: HTMLCanvasElement;
  private pointerLockEnabled = false;
  private onPointerLockChange?: (locked: boolean) => void;

  constructor(canvas: HTMLCanvasElement, onPointerLockChange?: (locked: boolean) => void) {
    this.canvas = canvas;
    this.onPointerLockChange = onPointerLockChange;

    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    window.addEventListener('mousemove', this.handleMouseMove);
    window.addEventListener('mouseup', this.handleMouseUp);
    canvas.addEventListener('mousedown', this.handleMouseDown);
    document.addEventListener('pointerlockchange', this.handlePointerLockChange);
  }

  public setPointerLockEnabled(enabled: boolean): void {
    this.pointerLockEnabled = enabled;
    if (!enabled && document.pointerLockElement === this.canvas) {
      document.exitPointerLock?.();
    }
  }

  public requestPointerLock(): void {
    if (!this.pointerLockEnabled) return;
    if (document.pointerLockElement === this.canvas) return;
    try {
      this.canvas.requestPointerLock?.();
    } catch {
      // Fallback drag-look remains active automatically
    }
  }

  public isPointerLocked(): boolean {
    return document.pointerLockElement === this.canvas;
  }

  public isDown(code: string): boolean {
    return this.keys.has(code);
  }

  public wasPressed(code: string): boolean {
    return this.justPressed.has(code);
  }

  public consumeMouseDelta(): { dx: number; dy: number } {
    const out = { dx: this.mouseDeltaX, dy: this.mouseDeltaY };
    this.mouseDeltaX = 0;
    this.mouseDeltaY = 0;
    return out;
  }

  public endFrame(): void {
    this.justPressed.clear();
  }

  public reset(): void {
    this.keys.clear();
    this.justPressed.clear();
    this.mouseDeltaX = 0;
    this.mouseDeltaY = 0;
    this.isDragging = false;
  }

  public getMoveAxis(): { x: number; y: number } {
    let x = 0;
    let y = 0;
    if (this.isDown('KeyW') || this.isDown('ArrowUp')) y += 1;
    if (this.isDown('KeyS') || this.isDown('ArrowDown')) y -= 1;
    if (this.isDown('KeyD') || this.isDown('ArrowRight')) x += 1;
    if (this.isDown('KeyA') || this.isDown('ArrowLeft')) x -= 1;
    const len = Math.hypot(x, y);
    if (len > 1) {
      x /= len;
      y /= len;
    }
    return { x, y };
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    window.removeEventListener('mousemove', this.handleMouseMove);
    window.removeEventListener('mouseup', this.handleMouseUp);
    this.canvas.removeEventListener('mousedown', this.handleMouseDown);
    document.removeEventListener('pointerlockchange', this.handlePointerLockChange);
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    const prevented = ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'];
    if (prevented.includes(e.code)) {
      e.preventDefault();
    }
    if (!this.keys.has(e.code)) {
      this.justPressed.add(e.code);
    }
    this.keys.add(e.code);
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private handleBlur = (): void => {
    this.keys.clear();
    this.isDragging = false;
  };

  private handleVisibilityChange = (): void => {
    if (document.hidden) {
      this.keys.clear();
      this.isDragging = false;
    }
  };

  private handleMouseDown = (e: MouseEvent): void => {
    if (e.button === 0 || e.button === 2) {
      this.isDragging = true;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
    }
    if (this.pointerLockEnabled && e.button === 0 && document.pointerLockElement !== this.canvas) {
      this.requestPointerLock();
    }
  };

  private handleMouseUp = (): void => {
    this.isDragging = false;
  };

  private handleMouseMove = (e: MouseEvent): void => {
    if (document.pointerLockElement === this.canvas) {
      this.mouseDeltaX += e.movementX;
      this.mouseDeltaY += e.movementY;
    } else if (this.isDragging) {
      this.mouseDeltaX += e.clientX - this.lastMouseX;
      this.mouseDeltaY += e.clientY - this.lastMouseY;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
    }
  };

  private handlePointerLockChange = (): void => {
    this.onPointerLockChange?.(document.pointerLockElement === this.canvas);
  };
}
