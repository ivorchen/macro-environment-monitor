"use client";

import { ArrowUpRight } from "lucide-react";

import { useI18n } from "@/lib/i18n";

const copy = {
  en: {
    market: "U.S. equities",
    title: "Macro Environment",
    accent: "Monitor",
    description: "Track the indicators behind the weekly macro score and revisit how they moved through past market cycles.",
    contact: "Code and contact",
    repository: "GitHub repository",
    email: "Email",
    invitation: "Have a question or concern, or interested in the project? I’d love to hear from you.",
    by: "Created by",
    website: "Personal website",
  },
  "zh-CN": {
    market: "美国股市",
    title: "宏观环境",
    accent: "监测",
    description: "追踪每周宏观评分背后的指标，回看它们在历次市场周期中的变化。",
    contact: "代码与联系",
    repository: "GitHub 代码仓库",
    email: "电子邮件",
    invitation: "如果你有问题、顾虑，或对这个项目感兴趣，欢迎联系我。",
    by: "作者",
    website: "个人网站",
  },
  "zh-TW": {
    market: "美國股市",
    title: "宏觀環境",
    accent: "監測",
    description: "追蹤每週宏觀評分背後的指標，回顧它們在歷次市場週期中的變化。",
    contact: "程式碼與聯絡",
    repository: "GitHub 程式碼儲存庫",
    email: "電子郵件",
    invitation: "如果你有疑問、顧慮，或對這個專案感興趣，歡迎聯絡我。",
    by: "作者",
    website: "個人網站",
  },
};

export function SiteFooter() {
  const { locale } = useI18n();
  const text = copy[locale];

  return (
    <footer className="site-footer">
      <div className="site-footer-panel">
        <div className="site-footer-grid">
          <div>
            <p className="site-footer-kicker"><span aria-hidden="true" />{text.market}</p>
            <h2>{text.title} <em>{text.accent}</em></h2>
            <p className="site-footer-description">{text.description}</p>
            <p className="site-footer-description">{text.invitation}</p>
          </div>
          <nav className="site-footer-nav" aria-label={text.contact}>
            <p>{text.contact}</p>
            <a href="https://github.com/ivorchen/macro-environment-monitor">
              {text.repository}<ArrowUpRight size={16} aria-hidden="true" />
            </a>
            <a href="mailto:ivorchen0810@hotmail.com">
              {text.email}<ArrowUpRight size={16} aria-hidden="true" />
            </a>
            <a href="https://www.linkedin.com/in/ivor-chen-9380a64b/">
              LinkedIn<ArrowUpRight size={16} aria-hidden="true" />
            </a>
          </nav>
        </div>

        <div className="site-footer-credit">
          <span>{text.by} <strong>Ivor Chen</strong></span>
          <a href="https://ivorchen.github.io/">
            {text.website}<ArrowUpRight size={14} aria-hidden="true" />
          </a>
        </div>
      </div>
    </footer>
  );
}
