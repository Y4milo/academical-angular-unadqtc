import { ComponentFixture, TestBed } from '@angular/core/testing';

import { SignatureStepView, SignatureStepsComponent } from './signature-steps.component';

describe('SignatureStepsComponent live marks', () => {
  let fixture: ComponentFixture<SignatureStepsComponent>;
  const step = (key: string, state: SignatureStepView['state']): SignatureStepView => ({ key, person: `Persona ${key}`, office: key.toUpperCase(), state, role: null, status: { label: state, severity: 'secondary' } });
  const nodes = () => Array.from<HTMLElement>(fixture.nativeElement.querySelectorAll('.node'));
  const show = (steps: SignatureStepView[]) => {
    fixture.componentRef.setInput('steps', steps);
    fixture.detectChanges();
  };

  beforeEach(async () => {
    jasmine.clock().install();
    await TestBed.configureTestingModule({ imports: [SignatureStepsComponent] }).compileComponents();
    fixture = TestBed.createComponent(SignatureStepsComponent);
  });
  afterEach(() => jasmine.clock().uninstall());

  it('marks nothing when the screen first shows the steps', () => {
    show([step('oti', 'signed'), step('opp', 'active'), step('pco', 'waiting')]);

    expect(nodes().some(node => node.classList.contains('live-pop') || node.classList.contains('live-ring'))).toBeFalse();
  });

  it('makes the office that signed bounce to green and rings the one whose turn it is now', () => {
    show([step('oti', 'signed'), step('opp', 'active'), step('pco', 'waiting')]);
    show([step('oti', 'signed'), step('opp', 'signed'), step('pco', 'active')]);

    expect(nodes()[0].classList).not.toContain('live-pop');
    expect(nodes()[1].classList).toContain('live-pop');
    expect(nodes()[2].classList).toContain('live-ring');
  });

  it('removes the marks after two seconds', () => {
    show([step('opp', 'active'), step('pco', 'waiting')]);
    show([step('opp', 'signed'), step('pco', 'active')]);
    expect(nodes()[0].classList).toContain('live-pop');

    jasmine.clock().tick(2000);
    fixture.detectChanges();

    expect(nodes().some(node => node.classList.contains('live-pop') || node.classList.contains('live-ring'))).toBeFalse();
  });

  it('does not mark a step that only changes between waiting and skipped, nor a step that appears', () => {
    show([step('oti', 'signed'), step('ogc', 'waiting')]);
    show([step('oti', 'signed'), step('ogc', 'skipped'), step('new', 'waiting')]);

    expect(nodes().some(node => node.classList.contains('live-pop') || node.classList.contains('live-ring'))).toBeFalse();
  });
});
