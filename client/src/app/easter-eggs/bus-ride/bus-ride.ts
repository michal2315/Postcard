import { ChangeDetectionStrategy, Component, effect, ElementRef, inject, input, output } from '@angular/core';
import { planBusRide, RIDE_DURATION_MS, type RoadPoint } from './bus-route';

/**
 * Easter egg: a little red London bus that drives along a chart line and off its end.
 * Goes inside the chart's svg, and starts driving as soon as it appears.
 */
@Component({
  selector: 'g[pcBusRide]',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './bus-ride.html',
  styleUrl: './bus-ride.css',
  host: { 'aria-hidden': 'true' },
})
export class BusRide {
  readonly road = input.required<readonly RoadPoint[]>();
  readonly finished = output();

  private readonly bus = inject<ElementRef<SVGGElement>>(ElementRef).nativeElement;
  private ride: Animation | undefined;

  constructor() {
    // When the line changes mid-ride (a refresh or a resize), carry on from the same moment on the new line.
    effect(() => {
      const elapsedMs = this.ride?.currentTime ?? 0;
      this.ride?.cancel();
      this.ride = this.bus.animate(planBusRide(this.road()), { duration: RIDE_DURATION_MS, fill: 'both' });
      this.ride.currentTime = elapsedMs;
      this.ride.onfinish = () => this.finished.emit();
    });
  }
}
