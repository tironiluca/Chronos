import { Signal, computed } from '@angular/core';
import { httpResource } from '@angular/common/http';

export interface ApiResource<T> {
  readonly value: Signal<T | undefined>;
  readonly isLoading: Signal<boolean>;
  readonly error: Signal<Error | undefined>;
  reload(): boolean;
}

// httpResource for every GET in core/api, with one difference: value() is undefined once a request
// has failed, where httpResource's own value() throws. Templates and computeds read value() freely
// next to their error() branch, and that throw would take the whole view down instead of letting
// it show its "Could not load ..." message.
//
// A url source returning undefined skips the request, same as httpResource.
export function apiResource<T>(url: () => string | undefined): ApiResource<T> {
  const resource = httpResource<T>(url);
  return {
    value: computed(() => (resource.hasValue() ? resource.value() : undefined)),
    isLoading: resource.isLoading,
    error: resource.error,
    reload: () => resource.reload()
  };
}
