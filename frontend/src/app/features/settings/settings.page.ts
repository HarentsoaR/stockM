import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { SettingsApi } from '../../core/services/settings.api';
import { ToastService } from '../../core/services/toast.service';
import { ConfigStore } from '../../core/services/config.store';
import { SettingsView } from '../../core/models/settings';

@Component({
  selector: 'app-settings',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, MatButtonModule],
  template: `
    <h1 class="type-display m-0 text-[28px] text-ink">Paramètres de la boutique</h1>
    <p class="mt-1 text-sm text-ink-subtle">ADMIN uniquement. Alias STORE_TIMEZONE autorisé pour le fuseau.</p>

    @if (loaded()) {
      <form [formGroup]="form" (ngSubmit)="save()" class="card mt-4 grid gap-4 p-4 sm:grid-cols-2">
        <label class="grid gap-1 text-[13px] text-ink-muted">Nom de la boutique * (max 120)
          <input formControlName="storeName" class="login-input" />
        </label>
        <label class="grid gap-1 text-[13px] text-ink-muted">Devise (ISO 3 lettres) *
          <input formControlName="currency" class="login-input w-28" maxlength="3" placeholder="MGA" />
          <span class="text-[11px] text-ink-tertiary">Ariary : MGA — affiché « 12 500 Ar ». Euro : EUR.</span>
        </label>
        <label class="grid gap-1 text-[13px] text-ink-muted">Adresse (max 255)
          <input formControlName="address" class="login-input" />
        </label>
        <label class="grid gap-1 text-[13px] text-ink-muted">Téléphone (max 40)
          <input formControlName="phone" class="login-input" />
        </label>
        <label class="grid gap-1 text-[13px] text-ink-muted">Email (max 255)
          <input formControlName="email" type="email" class="login-input" />
        </label>
        <label class="grid gap-1 text-[13px] text-ink-muted">Fuseau (max 60)
          <input formControlName="timeZone" class="login-input" placeholder="STORE_TIMEZONE ou Europe/Paris" />
        </label>
        <label class="grid gap-1 text-[13px] text-ink-muted sm:col-span-2">Pied de reçu (max 255)
          <input formControlName="receiptFooter" class="login-input" />
        </label>
        <label class="grid gap-1 text-[13px] text-ink-muted">Seuil stock faible (≥ 0)
          <input formControlName="lowStockThreshold" type="number" min="0" class="login-input w-28" />
        </label>
        <label class="grid gap-1 text-[13px] text-ink-muted">Plafond remise % (0–100)
          <input formControlName="maxDiscountPercent" type="number" min="0" max="100" class="login-input w-28" />
        </label>
        <div class="sm:col-span-2">
          <button type="submit" mat-flat-button class="login-cta" [disabled]="form.invalid || saving()">
            {{ saving() ? 'Enregistrement…' : 'Enregistrer' }}
          </button>
        </div>
      </form>
    } @else {
      <p class="text-ink-subtle">Chargement…</p>
    }
  `,
})
export class SettingsPage {
  private readonly api = inject(SettingsApi);
  private readonly toast = inject(ToastService);
  private readonly configStore = inject(ConfigStore);
  private readonly fb = inject(FormBuilder);

  readonly loaded = signal(false);
  readonly saving = signal(false);

  readonly form = this.fb.nonNullable.group({
    storeName: ['', []],
    address: [''],
    phone: [''],
    email: [''],
    currency: ['', []],
    timeZone: [''],
    receiptFooter: [''],
    lowStockThreshold: [null as number | null],
    maxDiscountPercent: [null as number | null],
  });

  constructor() {
    this.load();
  }

  load(): void {
    this.api.getSettings().subscribe({
      next: (v: SettingsView) => {
        this.form.reset({
          storeName: v.storeName,
          address: v.address ?? '',
          phone: v.phone ?? '',
          email: v.email ?? '',
          currency: v.currency,
          timeZone: v.timeZone ?? '',
          receiptFooter: v.receiptFooter ?? '',
          lowStockThreshold: v.lowStockThreshold,
          maxDiscountPercent: v.maxDiscountPercent,
        });
        this.loaded.set(true);
      },
      error: () => {},
    });
  }

  async save(): Promise<void> {
    if (this.form.invalid) return;
    const v = this.form.getRawValue();
    this.saving.set(true);
    try {
      await firstValue(this.api.updateSettings({
        storeName: v.storeName.trim(),
        currency: v.currency.trim().toUpperCase(),
        address: v.address || null,
        phone: v.phone || null,
        email: v.email || null,
        timeZone: v.timeZone || null,
        receiptFooter: v.receiptFooter || null,
        lowStockThreshold: v.lowStockThreshold,
        maxDiscountPercent: v.maxDiscountPercent,
      }));
      this.toast.success('Paramètres enregistrés');
      void this.configStore.load();
    } catch (err: unknown) {
      this.toast.error(err && typeof err === 'object' && 'message' in err ? String((err as { message?: string }).message) : 'Échec');
    } finally {
      this.saving.set(false);
    }
  }
}

import { firstValueFrom } from 'rxjs';
function firstValue<T>(obs: import('rxjs').Observable<T>): Promise<T> {
  return firstValueFrom(obs);
}
