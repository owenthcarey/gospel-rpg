import { DeviceEventFactory } from '@babylonjs/core/DeviceInput/eventFactory';
import { DeviceType } from '@babylonjs/core/DeviceInput/InputDevices/deviceEnums';

/**
 * When the canvas loses the keyboard with a button still down, as it does to the menu of a
 * right-click, Babylon lets the button go with an event of its own making. It always calls the
 * mouse pointer 1. Firefox calls it 0, so there the button was held for good, and after one
 * right-click no click on the ground was a tap again. The event now names the mouse that is down.
 */
export function releaseTheMouseThatIsDown(target: EventTarget = window): () => void {
  const make = DeviceEventFactory.CreateDeviceEvent;
  let mouse: number | undefined;
  const press = (event: Event) => {
    const { pointerType, pointerId } = event as PointerEvent;
    if (pointerType === 'mouse') mouse = pointerId;
  };
  target.addEventListener('pointerdown', press, true);
  DeviceEventFactory.CreateDeviceEvent = (type, ...rest) => {
    const event = make.call(DeviceEventFactory, type, ...rest);
    if (type === DeviceType.Mouse && mouse !== undefined && 'pointerId' in event)
      (event as { pointerId: number }).pointerId = mouse;
    return event;
  };
  return () => {
    target.removeEventListener('pointerdown', press, true);
    DeviceEventFactory.CreateDeviceEvent = make;
  };
}
