const noticeData = {
    date: "04/12/2026",
    content: [
        "Anaglyph Piano cập nhật Version 2",
        "Tải bài hát và tự động bắt nhịp, tốc độ với tính năng mới"
    ]
};

document.addEventListener("DOMContentLoaded", function () {
    const noticeContentDiv = document.getElementById("notice-content");
    if (noticeContentDiv && typeof noticeData !== "undefined") {
        let listHtml = noticeData.content.map(item => `<li>${item}</li>`).join("");
        noticeContentDiv.innerHTML = `
            <div class="notice-date">Update ngày ${noticeData.date}</div>
            <ul class="notice-list">
                ${listHtml}
            </ul>
        `;
    }
});
