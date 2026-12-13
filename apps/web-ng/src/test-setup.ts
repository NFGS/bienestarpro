import '@angular/compiler';
import { afterEach } from 'vitest';
import { getTestBed, TestBed } from '@angular/core/testing';
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing';

getTestBed().initTestEnvironment(BrowserTestingModule, platformBrowserTesting());

// Vitest no expone los globales de Jasmine que Angular usa para limpiar TestBed: se hace aquí.
afterEach(() => {
  TestBed.resetTestingModule();
});
