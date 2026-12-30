const filters = document.querySelector('.filters');
const descriptions = {
  全部: '4 人参与，4 条负责关系，3 条协作关系',
  负责: '许乐负责订单，周远负责支付，陈宇负责仓储，陆可负责物流',
  协作: '许乐协作支付，周远和陆可协作仓储'
};
filters.hidden = false;
filters.addEventListener('click', event => {
  const selected = event.target.closest('button');
  if (!selected) return;
  for (const button of filters.querySelectorAll('button')) {
    button.setAttribute('aria-pressed', String(button === selected));
  }
  document.querySelector('figure').dataset.filter = selected.textContent;
  document.querySelector('#summary').textContent = descriptions[selected.textContent];
});
