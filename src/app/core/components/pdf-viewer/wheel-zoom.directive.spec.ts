import { listenWheelZoom } from './wheel-zoom.directive';

describe('listenWheelZoom', () => {
  function create() {
    const area = document.createElement('div');
    const steps: number[] = [];
    listenWheelZoom(area, wheel => steps.push(wheel.step));
    const roll = (deltaY: number, more: WheelEventInit = {}) => {
      const event = new WheelEvent('wheel', { deltaY, ctrlKey: true, cancelable: true, ...more });
      area.dispatchEvent(event);

      return event;
    };

    return { steps, roll };
  }

  it('asks for one step per notch and keeps the browser from zooming the page', () => {
    const { steps, roll } = create();
    expect(roll(-100).defaultPrevented).toBe(true);
    roll(120);
    roll(3, { deltaMode: 1 });
    expect(steps).toEqual([1, -1, -1]);
  });

  it('leaves the wheel without Ctrl to scroll', () => {
    const { steps, roll } = create();
    expect(roll(-100, { ctrlKey: false }).defaultPrevented).toBe(false);
    expect(steps).toEqual([]);
  });

  it('adds up the small movements of a pinch, and starts again when it turns back', () => {
    const { steps, roll } = create();
    for (let i = 0; i < 5; i++) roll(-9);
    expect(steps).toEqual([]);
    roll(9);
    roll(-40);
    expect(steps).toEqual([]);
    roll(-15);
    expect(steps).toEqual([1]);
  });
});
