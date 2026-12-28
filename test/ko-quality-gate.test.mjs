import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { assessTranslationQuality, applyDeterministicFixes } from '../worker/index.js';

const base = {
  target: 'AWS 계정을 운영하는 클라우드 엔지니어',
  features: '기능 하나, 기능 둘, 기능 셋',
  regions: '모든 리전',
  status: ['정식 출시'],
};
const reasonsFor = (card, row) => assessTranslationQuality({ ...base, ...card }, row, 'ko').reasons;

describe('Korean quality gate: observed production defects', () => {
  test('version dots corrupted into middle dots are flagged', () => {
    const r = reasonsFor(
      { title: 'AWS Control Tower AFT 1.25.0 유럽 소버린 클라우드 지원', summary: 'AWS Control Tower AFT 1·25·0은 유럽 소버린 클라우드에서 사용할 수 있게 되었습니다.' },
      { title_en: 'AWS Control Tower AFT 1.25.0', description_en: 'AFT 1.25.0 is available.' },
    );
    assert.ok(r.includes('version-corrupted'));
  });

  test('a repeated word in the title is flagged', () => {
    const r = reasonsFor(
      { title: 'Replicas Replicas 지원', summary: 'Replicas 기능에서 읽기 전용 복제본을 만들 수 있게 되었습니다.' },
      { title_en: 'Replicas', description_en: 'Read replicas are supported.' },
    );
    assert.ok(r.includes('title-repeated-word'));
  });

  test('an English term followed by its Korean transliteration is a repeated word', () => {
    const r = reasonsFor(
      { title: 'Oracle Database Client Drivers Dashboard 대시보드, 클라이언트 드라이버 모니터링 기능 추가', summary: 'Oracle Database Client Drivers 대시보드로 드라이버 버전과 세션 수를 모니터링할 수 있습니다.' },
      { title_en: 'Client Drivers Dashboard', description_en: 'Monitor drivers.' },
    );
    assert.ok(r.includes('title-repeated-word'));
  });

  test('a list-style title is flagged; a normal comma title is not', () => {
    const row = { title_en: 'TIP', description_en: 'Trusted identity propagation.' };
    const list = reasonsFor({ title: 'Amazon SageMaker, AWS Lake Formation, AWS Glue, Amazon EMR, Amazon Redshift 신뢰된 ID 전파 확장', summary: 'IAM Identity Center로 신뢰된 ID 전파를 여러 서비스에서 설정할 수 있습니다.' }, row);
    assert.ok(list.includes('title-is-list'));
    const ok = reasonsFor({ title: 'Amazon S3, 기본 저장소 클래스 설정 추가', summary: 'S3 Intelligent-Tiering을 기본 저장소 클래스로 설정할 수 있습니다.' }, row);
    assert.equal(ok.includes('title-is-list'), false);
  });

  test('a very short summary of a long source is flagged; a short source is not', () => {
    const longSrc = { title_en: 'X', description_en: 'word '.repeat(150) };
    const thin = reasonsFor({ title: 'IAM 신뢰된 ID 전파 확장', summary: '신뢰된 ID 전파를 설정하는 방법을 간소화했습니다.' }, longSrc);
    assert.ok(thin.includes('summary-too-thin'));
    const shortSrc = reasonsFor({ title: 'IAM 신뢰된 ID 전파 확장', summary: '신뢰된 ID 전파를 설정하는 방법을 간소화했습니다.' }, { title_en: 'X', description_en: 'Short.' });
    assert.equal(shortSrc.includes('summary-too-thin'), false);
  });

  test('a summary that drops every figure of a numeric source is flagged; keeping one passes', () => {
    const row = { title_en: 'EC2 G7', description_en: 'G7 delivers up to 4.6x AI inference performance and 244 GB of memory.' };
    const dropped = reasonsFor({ title: 'Amazon EC2 G7 인스턴스 추가 리전 제공', summary: 'Amazon EC2 G7 인스턴스에서 성능이 향상됩니다. 더 많은 워크로드를 처리합니다.' }, row);
    assert.ok(dropped.includes('summary-drops-specifics'));
    const kept = reasonsFor({ title: 'Amazon EC2 G7 인스턴스 추가 리전 제공', summary: 'Amazon EC2 G7 인스턴스는 G6보다 최대 4.6배 높은 AI 추론 성능을 제공합니다.' }, row);
    assert.equal(kept.includes('summary-drops-specifics'), false);
  });
});

describe('Korean summary trimming keeps version dots', () => {
  test('a 3-sentence summary is cut to 2 without turning 1.25.0 into 1·25·0', () => {
    const out = applyDeterministicFixes({
      title: 'AWS Control Tower AFT 1.25.0 유럽 소버린 클라우드 지원',
      summary: 'AFT 1.25.0은 유럽 소버린 클라우드에서 사용할 수 있게 되었습니다. 버전 1.25.0은 VPC 설정을 자동화합니다. 세 번째 문장입니다.',
      target: 'AWS 계정을 운영하는 클라우드 엔지니어',
      features: '기능 하나, 기능 둘, 기능 셋',
      regions: '모든 리전',
      status: ['정식 출시'],
    }, { title_en: 'AWS Control Tower AFT 1.25.0', description_en: 'AFT 1.25.0 is available.', csp: 'aws' }, 'ko');
    assert.ok(out.summary.includes('1.25.0'));
    assert.equal(out.summary.includes('·'), false);
    assert.equal(out.summary.includes('세 번째'), false);
  });
});
