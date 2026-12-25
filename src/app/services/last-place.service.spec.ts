import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { LastPlaceService } from './last-place.service';
import { LoginService } from './login.service';

@Component({ template: '' })
class Blank {}

describe('LastPlaceService', () => {
  let person: { id: string } | null;
  const guard = () => true;

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    person = { id: '5' };
    TestBed.configureTestingModule({ providers: [
      provideRouter([{ path: 'login', component: Blank }, { path: '', canActivate: [guard], children: [{ path: '**', component: Blank }] }]),
      { provide: LoginService, useValue: { getUser: () => person } },
    ] });
    TestBed.inject(LastPlaceService).start();
  });
  afterEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  const visit = (url: string) => TestBed.inject(Router).navigateByUrl(url);
  const take = () => TestBed.inject(LastPlaceService).take();

  it('goes back once to the last screen of the same person', async () => {
    await visit('/events/7?tab=sessions');
    person = null;
    await visit('/login');
    person = { id: '5' };

    expect(take()).toBe('/events/7?tab=sessions');
    expect(take()).toBeNull();
  });

  it('does not take another person to that screen', async () => {
    await visit('/events/7');
    person = { id: '6' };

    expect(take()).toBeNull();
  });

  it('prefers the address asked for without a session', async () => {
    await visit('/events/7');
    TestBed.inject(LastPlaceService).request('/events/9');

    expect(take()).toBe('/events/9');
  });

  it('ignores addresses of other sites and the sign-in', () => {
    for (const url of ['//evil.test/x', 'https://evil.test', '/login', null]) {
      TestBed.inject(LastPlaceService).request(url);
      expect(take()).toBeNull();
    }
  });
});
