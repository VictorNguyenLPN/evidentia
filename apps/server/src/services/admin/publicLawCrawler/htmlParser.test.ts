// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { parseLegalHtmlToBody } from './htmlParser';

describe('parseLegalHtmlToBody', () => {
  it('returns empty body for blank or null HTML', () => {
    expect(parseLegalHtmlToBody('')).toEqual({ preamble: [], sections: [] });
    expect(parseLegalHtmlToBody('   \n\t ')).toEqual({ preamble: [], sections: [] });
    expect(parseLegalHtmlToBody(null)).toEqual({ preamble: [], sections: [] });
  });

  it('strips untrusted executable and interactive tags before parsing hierarchy', () => {
    const html = `
      <div>
        <script>window.__xss = 1;</script>
        <style>.hidden { display: none; }</style>
        <button onclick="alert(1)">Xem lịch sử</button>
        <iframe src="https://evil.example"></iframe>
        <form><input value="secret" /></form>
        <p>QUỐC HỘI</p>
        <h2>Chương I</h2>
        <h3>QUY ĐỊNH CHUNG</h3>
        <p><strong>Điều 1. Phạm vi điều chỉnh</strong></p>
        <p>1. Luật này quy định về giao dịch điện tử.</p>
        <p>a) Cơ quan, tổ chức, cá nhân.</p>
      </div>
    `;

    const body = parseLegalHtmlToBody(html);
    expect(body.preamble).toEqual(['QUỐC HỘI']);
    expect(body.sections).toEqual([
      {
        children: [
          {
            children: [
              {
                children: [
                  {
                    children: [],
                    heading: 'Điểm a',
                    paragraphs: ['Cơ quan, tổ chức, cá nhân.'],
                  },
                ],
                heading: 'Khoản 1',
                paragraphs: ['Luật này quy định về giao dịch điện tử.'],
              },
            ],
            heading: 'Điều 1. Phạm vi điều chỉnh',
            paragraphs: [],
          },
        ],
        heading: 'Chương I. QUY ĐỊNH CHUNG',
        paragraphs: [],
      },
    ]);
  });

  it('parses Phần / Chương / Mục / Tiểu mục / Điều / Khoản / Điểm with NFC normalization', () => {
    const nfd = 'Điều 2. Áp dụng pháp luật'.normalize('NFD');
    const html = `
      <p>Phần thứ nhất</p>
      <p>QUY ĐỊNH CHUNG</p>
      <p>Chương I</p>
      <p>Mục 1. Nguyên tắc</p>
      <p>Tiểu mục 1. Phạm vi</p>
      <p>${nfd}</p>
      <p>1. Quy định khoản một.</p>
      <p>a) Điểm a nội dung.</p>
      <p>đ) Điểm đ tiếng Việt.</p>
    `;

    const body = parseLegalHtmlToBody(html);
    expect(body.sections).toHaveLength(1);
    expect(body.sections[0].heading).toBe('Phần thứ nhất. QUY ĐỊNH CHUNG');
    const chapter = body.sections[0].children[0];
    expect(chapter.heading).toBe('Chương I');
    const section = chapter.children[0];
    expect(section.heading).toBe('Mục 1. Nguyên tắc');
    const subsection = section.children[0];
    expect(subsection.heading).toBe('Tiểu mục 1. Phạm vi');
    const article = subsection.children[0];
    expect(article.heading).toBe('Điều 2. Áp dụng pháp luật'.normalize('NFC'));
    expect(article.children[0].heading).toBe('Khoản 1');
    expect(article.children[0].children.map((c) => c.heading)).toEqual(['Điểm a', 'Điểm đ']);
  });
});
