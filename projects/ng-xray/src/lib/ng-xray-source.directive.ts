import { Directive, ElementRef, Input, OnDestroy } from '@angular/core';

const bindings = new WeakMap<Element, NgXraySourceDirective>();

// Angular 12 declares this in NgXrayModule. The modern compiler defaults it to standalone.
@Directive({ selector: '[ngXraySource]' })
export class NgXraySourceDirective implements OnDestroy {
  @Input() ngXraySource?: object | null;
  @Input() ngXrayDerivation?: string;

  constructor(private readonly element: ElementRef<Element>) {
    bindings.set(element.nativeElement, this);
  }

  ngOnDestroy(): void {
    bindings.delete(this.element.nativeElement);
  }
}

export function getSourceBinding(target: Element): NgXraySourceDirective | undefined {
  for (let element: Element | null = target; element; element = element.parentElement) {
    const binding = bindings.get(element);
    if (binding) {
      return binding;
    }
  }
  return undefined;
}
