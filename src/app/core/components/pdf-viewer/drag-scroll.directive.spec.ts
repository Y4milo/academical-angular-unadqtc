import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { DragScrollDirective } from './drag-scroll.directive';

@Component({
  imports: [DragScrollDirective],
  template: `<div appDragScroll style="width: 100px; height: 100px; overflow: auto"><div [style.width.px]="size" [style.height.px]="size"><a href="#aqui">enlace</a></div></div>`,
})
class Host { size = 400; }

describe('DragScrollDirective', () => {
  function create(size = 400) {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.size = size;
    fixture.detectChanges();
    const area = fixture.nativeElement.querySelector('div') as HTMLElement;
    area.setPointerCapture = () => undefined;
    const box = area.getBoundingClientRect();
    const send = (type: string, x: number, y: number, more: PointerEventInit = {}) =>
      area.dispatchEvent(new PointerEvent(type, { pointerType: 'mouse', button: 0, clientX: box.left + x, clientY: box.top + y, ...more }));

    return { area, send };
  }

  it('moves the content with the mouse in both directions, and stops when it is released', () => {
    const { area, send } = create();
    send('pointermove', 60, 60);
    expect(area.style.cursor).toBe('grab');
    send('pointerdown', 60, 60);
    expect(area.style.cursor).toBe('grabbing');
    send('pointermove', 20, 30);
    expect([area.scrollLeft, area.scrollTop]).toEqual([40, 30]);

    send('pointerup', 20, 30);
    send('pointermove', 0, 0);
    expect([area.scrollLeft, area.scrollTop]).toEqual([40, 30]);
  });

  it('leaves the finger, the other buttons and the scroll bars alone', () => {
    const { area, send } = create();
    send('pointerdown', 60, 60, { pointerType: 'touch' });
    send('pointermove', 20, 20);
    send('pointerdown', 60, 60, { button: 2 });
    send('pointermove', 20, 20);
    if (area.offsetWidth > area.clientWidth) {
      send('pointerdown', 98, 50);
      send('pointermove', 20, 20);
    }
    expect([area.scrollLeft, area.scrollTop]).toEqual([0, 0]);
  });

  it('lets a link be pressed', () => {
    const { area } = create();
    area.querySelector('a')!.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'mouse', button: 0, bubbles: true, clientX: 5, clientY: 5 }));
    expect(area.style.cursor).not.toBe('grabbing');
  });

  it('shows no hand when there is nothing to move', () => {
    const { area, send } = create(50);
    send('pointermove', 20, 20);
    expect(area.style.cursor).toBe('');
  });
});
