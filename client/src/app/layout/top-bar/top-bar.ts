import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RefreshTicker } from '../../core/refresh/refresh-ticker';
import { Icon } from '../../shared/icon/icon';
import { AppSwitcher } from '../app-switcher/app-switcher';
import { DateRangePicker } from '../date-range-picker/date-range-picker';

@Component({
  selector: 'pc-top-bar',
  imports: [AppSwitcher, DateRangePicker, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './top-bar.html',
  styleUrl: './top-bar.css',
})
export class TopBar {
  protected readonly refreshTicker = inject(RefreshTicker);

  protected readonly lastRefreshedTime = computed(() =>
    this.refreshTicker.lastRefreshedAt().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
  );
}
