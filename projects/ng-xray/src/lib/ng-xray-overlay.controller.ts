import type { ChangeDetectorRef, NgZone } from '@angular/core';
import type { NgXrayMatch } from './ng-xray-history';
import { getSourceBinding } from './ng-xray-source.directive';

interface OverlayRegistry {
  isInspecting: (() => boolean) & { set(value: boolean): void };
  activeMatch: (() => NgXrayMatch | null) & { set(value: NgXrayMatch | null): void };
  historyCount(): number;
  currentRoute(): string;
  findMatches(text: string, locale?: string): readonly NgXrayMatch[];
  findSources(source: object, displayedValue: string): readonly NgXrayMatch[];
}

export class NgXrayOverlayController {
  locked = false;
  hasTarget = false;
  copyStatus: 'idle' | 'copied' | 'manual' = 'idle';
  matches: readonly NgXrayMatch[] = [];
  matchIndex = 0;
  derived = false;
  derivation?: string;

  private readonly window: Window;
  private readonly keys: string[];
  private readonly shortcut: string;

  private target?: Element;
  private pendingTarget?: { element: Element | undefined };
  private frame?: number;

  constructor(
    readonly registry: OverlayRegistry,
    private readonly document: Document,
    private readonly host: HTMLElement,
    private readonly zone: NgZone,
    private readonly changeDetector: ChangeDetectorRef,
    readonly hotkey: string,
  ) {
    this.window = document.defaultView!;
    this.keys = hotkey
      .toLowerCase()
      .split('+')
      .map((key) => key.trim());
    this.shortcut = this.keys[this.keys.length - 1];
    this.zone.runOutsideAngular(() =>
      this.window.addEventListener('keydown', this.onKeyDown, true),
    );
  }

  destroy(): void {
    this.window.removeEventListener('keydown', this.onKeyDown, true);
    this.removeInspectionListeners();
  }

  toggle(): void {
    this.setInspecting(!this.registry.isInspecting());
  }

  unlock(): void {
    this.locked = false;
    this.clearTarget();
  }

  selectMatch(index: number): void {
    this.matchIndex = index;
    this.registry.activeMatch.set(this.matches[index] ?? null);
    this.copyStatus = 'idle';
    this.changeDetector.detectChanges();
    this.scheduleFrame();
  }

  async copyPath(match: NgXrayMatch): Promise<void> {
    let status: 'copied' | 'manual';
    try {
      const clipboard = this.window.navigator.clipboard;
      status = 'manual';
      if (typeof clipboard?.writeText === 'function') {
        await clipboard.writeText(match.jsonPath);
        status = 'copied';
      }
    } catch {
      status = 'manual';
    }
    if (this.locked && this.registry.activeMatch() === match) {
      this.copyStatus = status;
      this.changeDetector.detectChanges();
      if (status === 'manual') {
        const input = this.host.shadowRoot?.querySelector<HTMLInputElement>('.manual-path');
        input?.focus({ preventScroll: true });
        input?.select();
      }
      this.scheduleFrame();
    }
  }

  endpoint(url: string): string {
    try {
      const parsed = new URL(url, this.document.baseURI);
      return parsed.pathname + parsed.search;
    } catch {
      return url;
    }
  }

  private readonly onKeyDown = (event: KeyboardEvent) => {
    const escape = event.key === 'Escape' && this.registry.isInspecting();
    const toggle =
      !event.repeat &&
      (event.key.toLowerCase() === this.shortcut ||
        (event.altKey && event.code.toLowerCase() === `key${this.shortcut}`)) &&
      event.altKey === this.keys.includes('alt') &&
      event.ctrlKey === this.keys.includes('ctrl') &&
      event.metaKey === this.keys.includes('meta') &&
      event.shiftKey === this.keys.includes('shift');
    if (escape || toggle) {
      event.preventDefault();
      this.setInspecting(!escape && !this.registry.isInspecting());
    }
  };

  private setInspecting(inspecting: boolean): void {
    this.registry.isInspecting.set(inspecting);
    if (inspecting) {
      this.zone.runOutsideAngular(() => {
        this.window.addEventListener('mousemove', this.onMouseMove, { passive: true });
        this.window.addEventListener('click', this.onClick, true);
        this.window.addEventListener('scroll', this.scheduleFrame, {
          capture: true,
          passive: true,
        });
        this.window.addEventListener('resize', this.scheduleFrame, { passive: true });
      });
    } else {
      this.removeInspectionListeners();
      this.unlock();
    }
    this.changeDetector.detectChanges();
  }

  private removeInspectionListeners(): void {
    this.window.removeEventListener('mousemove', this.onMouseMove);
    this.window.removeEventListener('click', this.onClick, true);
    this.window.removeEventListener('scroll', this.scheduleFrame, true);
    this.window.removeEventListener('resize', this.scheduleFrame);
    if (this.frame !== undefined) {
      this.window.cancelAnimationFrame(this.frame);
      this.frame = undefined;
    }
    this.pendingTarget = undefined;
  }

  private readonly onMouseMove = (event: MouseEvent) => {
    if (!this.locked) {
      this.pendingTarget = { element: this.targetOf(event) };
      this.scheduleFrame();
    }
  };

  private readonly scheduleFrame = () => {
    this.frame ??= this.window.requestAnimationFrame(() => {
      this.frame = undefined;
      const pending = this.pendingTarget;
      this.pendingTarget = undefined;
      if (pending && !this.locked) {
        this.inspect(pending.element);
      } else if (this.target && !this.target.isConnected) {
        this.unlock();
        this.changeDetector.detectChanges();
      } else {
        this.position();
      }
    });
  };

  private readonly onClick = (event: MouseEvent) => {
    if (this.locked) {
      return;
    }
    const target = this.targetOf(event);
    if (target) {
      event.preventDefault();
      event.stopImmediatePropagation();
      this.locked = true;
      this.inspect(target);
    }
  };

  private targetOf(event: MouseEvent): Element | undefined {
    const path = event.composedPath();
    if (path.includes(this.host)) {
      return undefined;
    }
    const target = path[0] as Element | undefined;
    return target?.nodeType === 1 &&
      target !== this.document.body &&
      target !== this.document.documentElement
      ? target
      : undefined;
  }

  private inspect(target?: Element): void {
    if (!target?.isConnected) {
      this.clearTarget();
    } else {
      this.target = target;
      const element = target as HTMLElement;
      const text = target.matches('input:not([type="password"]), textarea, select')
        ? (target as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement).value
        : (element.innerText ?? element.textContent ?? '');
      const locale = target.closest('[lang]')?.getAttribute('lang') || undefined;
      const binding = getSourceBinding(target);
      this.derived = binding !== undefined;
      this.derivation = binding?.ngXrayDerivation;
      if (binding) {
        this.matches = binding.ngXraySource
          ? this.registry.findSources(binding.ngXraySource, text.trim())
          : [];
      } else {
        this.matches = this.registry.findMatches(text, locale);
      }
      this.matchIndex = 0;
      this.registry.activeMatch.set(this.matches[0] ?? null);
      this.hasTarget = true;
    }
    this.changeDetector.detectChanges();
    this.position();
  }

  private clearTarget(): void {
    this.target = undefined;
    this.matches = [];
    this.matchIndex = 0;
    this.derived = false;
    this.derivation = undefined;
    this.hasTarget = false;
    this.registry.activeMatch.set(null);
    this.copyStatus = 'idle';
  }

  private position(): void {
    if (!this.target) {
      return;
    }
    const rect = this.target.getBoundingClientRect();
    const outline = this.host.shadowRoot?.querySelector<HTMLElement>('.outline');
    if (!outline) {
      return;
    }
    Object.assign(outline.style, {
      left: `${rect.left}px`,
      top: `${rect.top}px`,
      width: `${rect.width}px`,
      height: `${rect.height}px`,
    });
    const tooltip = this.host.shadowRoot?.querySelector<HTMLElement>('.tooltip');
    if (tooltip) {
      const gap = 10;
      const maxLeft = this.window.innerWidth - tooltip.offsetWidth - gap;
      const maxTop = this.window.innerHeight - tooltip.offsetHeight - gap;
      const below = rect.bottom + gap;
      const above = rect.top - tooltip.offsetHeight - gap;
      const top = below <= maxTop || above < gap ? below : above;
      tooltip.style.left = `${Math.max(gap, Math.min(maxLeft, rect.left))}px`;
      tooltip.style.top = `${Math.max(gap, Math.min(maxTop, top))}px`;
    }
  }
}
