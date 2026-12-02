import { HttpErrorResponse, type HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { ToastController } from '@ionic/angular';
import { catchError, throwError } from 'rxjs';

export const httpErrorInterceptor: HttpInterceptorFn = (req, next) => {
  const toastCtrl = inject(ToastController);

  return next(req).pipe(
    catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse) {
        const message = resolveErrorMessage(error);
        void toastCtrl
          .create({
            message,
            duration: 3500,
            position: 'top',
            color: 'danger',
          })
          .then((toast) => toast.present())
          .catch(() => undefined);
      }
      return throwError(() => error);
    }),
  );
};

function resolveErrorMessage(error: HttpErrorResponse): string {
  if (error.status === 0) {
    return 'Network connection unavailable. Please check your internet connection.';
  }
  if (error.status === 401) {
    return 'Your session has expired. Please sign in again.';
  }
  if (error.status === 403) {
    return 'You do not have permission to perform this action.';
  }
  if (error.status === 404) {
    return 'The requested resource could not be found.';
  }
  if (error.status >= 500) {
    return 'Server error occurred. Please try again in a moment.';
  }

  const serverMessage =
    typeof error.error === 'object' && error.error !== null && 'message' in error.error
      ? String((error.error as { message: unknown }).message)
      : '';
  return serverMessage || error.message || 'An unexpected request error occurred.';
}
