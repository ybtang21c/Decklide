title: 分栏媒体容器验证
theme: Kestrel, 1
autoscale: true

[.column: width(3)]

## 栏内背景图片

- 左栏正文必须保持宽度，不得被右栏图片挤压。
- 未写布局的图片在分栏内是当前栏的背景，不是整页背景。
- 分栏组没有用 [.end-columns] 结束时，栏框延伸到内容区底部。

[.column: width(2)]

![](assets/landscape.png)

---

[.column: width(3)]

## 栏内右侧图片

- 栏内 right 图片应当相对所在栏的右半幅定位。
- 整页内容区的左右留白不得因栏内 right 图片而变窄。

[.column: width(2)]

![right](assets/landscape.png)
